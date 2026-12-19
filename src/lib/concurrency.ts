/**
 * items 를 최대 limit 개씩 동시에 처리한다. 결과는 items 순서대로 돌려준다.
 * 사진 수백 장을 한꺼번에 디코딩하면 휴대폰 메모리가 모자라므로 동시 처리 수를 제한한다.
 */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(Math.max(1, limit), items.length) }, worker),
  );
  return results;
}
