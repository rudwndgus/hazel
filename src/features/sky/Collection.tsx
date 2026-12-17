import { useState, useEffect, useRef } from "react";
import { Modal } from "../../components/Modal";
import type { Star } from "./skyStore";
import { star } from "./paper";
export const dateOf = (s: Star) =>
  new Date(s.created.seconds * 1000).toLocaleDateString("ko-KR");
function Mini({ s }: { s: Star }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (g) {
      g.clearRect(0, 0, 80, 80);
      star(g, s, 40, 40, 36, s.angle);
    }
  }, [s]);
  return <canvas ref={ref} width={80} height={80} style={{ width: 36 }} />;
}
export function Collection({
  all,
  items,
  texts,
  close,
  open,
  find,
}: {
  all: boolean;
  items: Star[];
  texts: Record<string, string>;
  close: () => void;
  open: (s: Star) => void;
  find: (s: Star) => void;
}) {
  const [filter, set] = useState(0);
  const rows = items
    .filter((s) => [true, !s.secret, s.secret, s.done][filter])
    .sort(
      (a, b) =>
        b.created.seconds - a.created.seconds ||
        b.created.nanoseconds - a.created.nanoseconds,
    );
  return (
    <Modal title={all ? "우리의 별" : "나의 별"} close={close}>
      <div className="wishbook">
        <p>
          전체 {items.length}개 · 이룬 소원 {items.filter((s) => s.done).length}
          개
        </p>
        <div className="segmented">
          {["전체", "공개", "비밀", "이룬 소원"].map((v, i) => (
            <button key={v} aria-pressed={filter === i} onClick={() => set(i)}>
              {v}
            </button>
          ))}
        </div>
        {!rows.length && <p>아직 별이 없어요.</p>}
        {rows.map((s) => (
          <article key={s.id}>
            <Mini s={s} />
            <div>
              <button onClick={() => open(s)}>
                {texts[s.id] || (s.secret ? "비밀 별" : "별 펼치기")}
              </button>
              <small>
                {dateOf(s)} · {s.secret ? "비밀" : "공개"}
                {s.done ? " · 이룬 소원" : ""}
              </small>
              <button onClick={() => find(s)}>하늘에서 별 찾기</button>
            </div>
          </article>
        ))}
      </div>
    </Modal>
  );
}
