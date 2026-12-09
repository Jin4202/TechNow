/**
 * 발행 주기 (D-62).
 *
 * **매일이 아니라 월·금 주 2회다** (2026-12-09 사용자 결정). 발굴·기사 생성
 * (`daily-pipeline`, 01:00)과 발행(`publish-batch`, 07:00)이 같은 요일에 돈다.
 * 태스크 id 의 `daily` 는 남겨 둔다 — id 를 바꾸면 Trigger.dev 에서 다른 태스크가
 * 되어 지난 실행 기록과 스케줄이 끊긴다.
 *
 * **환경변수가 아니라 상수인 이유**: Trigger.dev 의 선언형 스케줄(`cron`)은
 * 배포할 때 등록된다. 런타임에 읽는 환경변수로는 바꿀 수 없으므로, 여기서
 * 바꾸면 Trigger.dev 재배포가 필요하다. 프로필(편수)은 여전히 재배포 없이 바뀐다.
 *
 * 월 예산 환산(`cost-projection.ts`)도 이 값을 읽는다 — 요일을 바꾸면 예산선이
 * 따라 움직인다.
 */

/** cron 요일 번호. 0 = 일요일, 1 = 월요일 … 5 = 금요일 */
export const RUN_WEEKDAYS = [1, 5] as const;

export const SCHEDULE_TIMEZONE = 'America/Los_Angeles';

const weekdays = RUN_WEEKDAYS.join(',');

export const schedule = {
  /** 발굴 → 선정 → 기사 생성 → `ready` (D-04) */
  pipelineCron: `0 1 * * ${weekdays}`,
  /** `ready` 기사를 공개 (D-04) */
  publishCron: `0 7 * * ${weekdays}`,
  /**
   * 한 달 평균 실행 횟수. 주 n회 × 52주 / 12달.
   * 매일 돌던 시절의 30 자리에 들어간다 (D-07 계산식)
   */
  runsPerMonth: (RUN_WEEKDAYS.length * 52) / 12,
} as const;
