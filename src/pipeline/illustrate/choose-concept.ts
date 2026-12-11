import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';

import { readUsage, type AnthropicClient, type TokenUsage } from '@/clients/anthropic';
import { EFFORT, models } from '@/config/models';
import {
  buildArticleBrief,
  CONCEPT_INSTRUCTIONS,
  CONCEPT_SYSTEM,
  CoverConceptSchema,
  type CoverConcept,
} from '@/prompts/cover-concept';

/**
 * 커버에 무엇을 그릴지 정한다 (로드맵 5.2, D-38).
 *
 * 기사를 읽는 쪽이 장면을 고르고, 이미지 모델은 렌더링만 한다.
 * 출처 본문을 읽지 않으므로 D-06 의 캐시 프리픽스와 무관하다.
 */

export interface ArticleBrief {
  title: string;
  oneLineSummary: string;
  sections: readonly { heading: string; paragraphs: string[] }[];
}

export type ConceptFailure =
  /** 구조화 출력이 스키마에 맞지 않음 */
  | 'unparsable'
  /** 장면 설명이 비었거나 그릴 수 없음 */
  | 'empty-scene'
  /** max_tokens 에 걸려 출력이 잘림. 사고 토큰도 같은 한도를 쓴다 */
  | 'truncated'
  /** 안전 분류기가 거절함 (stop_reason: refusal) */
  | 'refused';

export interface ConceptResult {
  concept: CoverConcept | null;
  failure: ConceptFailure | null;
  detail?: string;
  usage: TokenUsage;
}

/** 장면 설명이 이보다 짧으면 그릴 것이 없다 */
const MIN_SCENE_CHARS = 20;

/**
 * 출력 한도.
 *
 * 처음엔 1000 이었다. 답 자체는 100 토큰 남짓이지만 Sonnet 은 thinking 을
 * 생략하면 adaptive 로 생각하고, 그 사고 토큰도 max_tokens 를 같이 쓴다.
 * 긴 기사에서 사고가 한도를 먹으면 출력이 잘리고 parsed_output 이 비어
 * 'unparsable' 로 떨어졌다 (2026-12-11, 커버 없이 hold-back 된 기사).
 * 한도는 상한일 뿐 쓴 만큼만 과금되므로 넉넉히 둔다
 */
const MAX_TOKENS = 16_000;
// 2026-12-11 의 실제 원인은 한도가 아니라 fal 안전 필터였다 (D-64). 한도는 그대로 둔다 —
// 잘림이 생기면 이제 'truncated' 로 따로 보인다

export async function chooseCoverConcept(
  claude: AnthropicClient,
  article: ArticleBrief,
  /** 재시도일 때 붙일 사유. 앞 장면이 안전 필터에 걸렸을 때 쓴다 (D-64) */
  retryNote?: string,
): Promise<ConceptResult> {
  const instructions = retryNote
    ? `${CONCEPT_INSTRUCTIONS}\n\nYOUR PREVIOUS SCENE WAS REJECTED\n${retryNote}`
    : CONCEPT_INSTRUCTIONS;

  const response = await claude.messages.parse({
    model: models.coverConcept,
    max_tokens: MAX_TOKENS,
    system: CONCEPT_SYSTEM,
    messages: [
      {
        role: 'user',
        content: `${buildArticleBrief(article)}\n\n${instructions}`,
      },
    ],
    output_config: {
      format: zodOutputFormat(CoverConceptSchema),
      effort: EFFORT.coverConcept,
    },
  });

  const usage = readUsage(response.usage);

  // 잘리거나 거절된 출력은 스키마 오류와 원인이 다르다. 같은 이름으로 묶으면
  // 로그만 보고는 한도를 올려야 하는지 프롬프트를 고쳐야 하는지 알 수 없다
  if (response.stop_reason === 'max_tokens') {
    return { concept: null, failure: 'truncated', detail: `max_tokens ${MAX_TOKENS}`, usage };
  }
  if (response.stop_reason === 'refusal') {
    return { concept: null, failure: 'refused', detail: 'stop_reason refusal', usage };
  }

  const parsed = CoverConceptSchema.safeParse(response.parsed_output);

  if (!parsed.success) {
    return { concept: null, failure: 'unparsable', detail: parsed.error.message, usage };
  }

  const scene = parsed.data.scene.trim();
  if (scene.length < MIN_SCENE_CHARS) {
    return { concept: null, failure: 'empty-scene', detail: scene, usage };
  }

  return {
    concept: { ...parsed.data, scene, rationale: parsed.data.rationale.trim() },
    failure: null,
    usage,
  };
}
