import { useState } from "react";
import { Download, LogOut, Leaf, Smartphone, ShieldCheck } from "lucide-react";
import { DateTime } from "luxon";
import { useStore, liveConfigured } from "../lib/store";
import { Modal } from "../components/Modal";
const cities = [
  {
    city: "New York",
    country: "United States",
    timezone: "America/New_York",
    latitude: 40.7128,
    longitude: -74.006,
  },
  {
    city: "Seoul",
    country: "South Korea",
    timezone: "Asia/Seoul",
    latitude: 37.5665,
    longitude: 126.978,
  },
  {
    city: "Los Angeles",
    country: "United States",
    timezone: "America/Los_Angeles",
    latitude: 34.0522,
    longitude: -118.2437,
  },
  {
    city: "Busan",
    country: "South Korea",
    timezone: "Asia/Seoul",
    latitude: 35.1796,
    longitude: 129.0756,
  },
];
export function Settings({ close }: { close: () => void }) {
  const store = useStore();
  const [person, setPerson] = useState({ ...store.me });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title="우리의 작은 설정" close={close}>
      <div className="settings">
        <div className="settings-brand">
          <Leaf size={24} />
          <strong>HAZEL</strong>
          <small>헤이즐 · 서로 다른 시간, 같은 일상</small>
        </div>
        <form
          className="editor"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              if (!DateTime.now().setZone(person.timezone).isValid)
                throw Error("올바른 IANA 시간대를 입력해주세요.");
              await store.updatePerson({
                name: person.name.trim(),
                city: person.city,
                country: person.country,
                timezone: person.timezone,
                latitude: person.latitude,
                longitude: person.longitude,
                color: person.color,
                avatar: person.avatar,
              });
              setSaved(true);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h3>나의 프로필</h3>
          <label>
            이름 · 애칭
            <input
              required
              maxLength={30}
              value={person.name}
              onChange={(e) => {
                setPerson({ ...person, name: e.target.value });
                setSaved(false);
              }}
            />
          </label>
          <div className="form-row">
            <label>
              나의 색
              <input
                type="color"
                value={person.color}
                onChange={(e) =>
                  setPerson({ ...person, color: e.target.value })
                }
              />
            </label>
            <label>
              아바타
              <select
                value={person.avatar}
                onChange={(e) =>
                  setPerson({ ...person, avatar: Number(e.target.value) })
                }
              >
                <option value="0">짧은 밤색 머리</option>
                <option value="1">긴 밤색 머리</option>
                <option value="2">따뜻한 금빛 머리</option>
              </select>
            </label>
          </div>
          <h3>내가 있는 곳</h3>
          <label>
            도시 프리셋
            <select
              value={
                cities.some((c) => c.city === person.city)
                  ? person.city
                  : "custom"
              }
              onChange={(e) => {
                const city = cities.find((c) => c.city === e.target.value);
                if (city) setPerson({ ...person, ...city });
              }}
            >
              {cities.map((c) => (
                <option key={c.city}>{c.city}</option>
              ))}
              <option value="custom">직접 입력</option>
            </select>
          </label>
          <div className="form-row">
            <label>
              도시
              <input
                required
                maxLength={60}
                value={person.city}
                onChange={(e) => setPerson({ ...person, city: e.target.value })}
              />
            </label>
            <label>
              국가
              <input
                required
                maxLength={60}
                value={person.country}
                onChange={(e) =>
                  setPerson({ ...person, country: e.target.value })
                }
              />
            </label>
          </div>
          <label>
            시간대
            <input
              required
              value={person.timezone}
              placeholder="America/New_York"
              onChange={(e) =>
                setPerson({ ...person, timezone: e.target.value })
              }
            />
          </label>
          <div className="form-row">
            <label>
              도시 중심 위도
              <input
                required
                type="number"
                step="any"
                min={-90}
                max={90}
                value={person.latitude}
                onChange={(e) =>
                  setPerson({ ...person, latitude: Number(e.target.value) })
                }
              />
            </label>
            <label>
              도시 중심 경도
              <input
                required
                type="number"
                step="any"
                min={-180}
                max={180}
                value={person.longitude}
                onChange={(e) =>
                  setPerson({ ...person, longitude: Number(e.target.value) })
                }
              />
            </label>
          </div>
          <small className="muted">
            도시만 변경하면 좌표와 시간대도 함께 확인해주세요. GPS는 사용하지
            않아요.
          </small>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button disabled={busy} className="primary">
            {busy ? "저장 중…" : saved ? "저장했어요" : "프로필 저장"}
          </button>
        </form>
        <section className="settings-section">
          <h3>화면과 소리</h3>
          <div className="form-row">
            <label>
              온도 단위
              <select
                value={store.data.preferences.temperatureUnit}
                onChange={(e) =>
                  store.setPreferences({
                    temperatureUnit: e.target.value as "c" | "f",
                  })
                }
              >
                <option value="c">섭씨 °C</option>
                <option value="f">화씨 °F</option>
              </select>
            </label>
            <label>
              시간 표시
              <select
                value={store.data.preferences.timeFormat}
                onChange={(e) =>
                  store.setPreferences({
                    timeFormat: e.target.value as "12" | "24",
                  })
                }
              >
                <option value="24">24시간</option>
                <option value="12">12시간</option>
              </select>
            </label>
          </div>
          <label className="check-label">
            <input
              type="checkbox"
              checked={store.data.preferences.motion}
              onChange={(e) =>
                store.setPreferences({ motion: e.target.checked })
              }
            />
            방 애니메이션
          </label>
          <small className="muted">
            기기의 동작 줄이기 설정을 우선해요. 효과음은 현재 제공하지 않아요.
          </small>
        </section>
        <section className="settings-section">
          <h3>우리의 공간</h3>
          <p className="connection-state">
            <ShieldCheck size={17} />
            {store.demo
              ? "로컬 체험 모드 · 이 브라우저에만 저장"
              : `${store.data.people.length}/2명 연결됨`}
          </p>
          <p className="muted">
            {store.demo
              ? "실제 공유와 로그인은 Firebase Spark 연결 후 사용할 수 있어요."
              : "인증된 두 사람만 일기와 일정에 접근할 수 있어요."}
          </p>
          <button
            className="full-button"
            onClick={async () => {
              try {
                await store.exportData();
              } catch (e) {
                store.setError((e as Error).message);
              }
            }}
          >
            <Download size={17} />
            일기·일정 JSON 내보내기
          </button>
        </section>
        <section className="settings-section">
          <h3>알림 · iOS 단축어</h3>
          <p>아직 외부 서비스가 연결되지 않았어요.</p>
          <p className="muted">
            Firebase 및 Cloudflare 설정 후 사용할 수 있어요. 현재 푸시 알림이나
            단축어 토큰을 발급하지 않습니다.
          </p>
          <details>
            <summary>단축어 설정 안내</summary>
            <ol>
              <li>Firebase Spark와 Cloudflare Free 설정을 완료해요.</li>
              <li>배포된 API에서 본인 전용 토큰을 발급받아요.</li>
              <li>단축어 앱에서 ‘URL의 콘텐츠 가져오기’를 추가해요.</li>
              <li>
                POST 방식, Authorization: Bearer 전용 토큰, JSON 본문으로 활동을
                보내요.
              </li>
              <li>홈 화면의 단축어 위젯에 추가해요.</li>
            </ol>
            <p className="muted">
              상세 설정은 저장소의 shortcuts/setup-guide.md를 참고해주세요. 실제
              iPhone 실행은 미검증 상태예요.
            </p>
          </details>
        </section>
        <section className="settings-section">
          <h3>
            <Smartphone size={16} />홈 화면에 HAZEL 추가하기
          </h3>
          <p className="muted">
            iPhone Safari에서 이 앱을 열고, 공유 메뉴에서 ‘홈 화면에 추가’를
            선택해주세요.
          </p>
          <small className="muted">
            날씨 제공:{" "}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo
            </a>{" "}
            · 개인 비상업용
          </small>
        </section>
        {liveConfigured && (
          <button
            className="full-button"
            onClick={async () => {
              await store.logout();
              close();
            }}
          >
            <LogOut size={17} />
            로그아웃
          </button>
        )}
        <p className="settings-footer">
          HAZEL · v1.0
          <br />
          우리의 하루가 조금 더 가까워지도록.
        </p>
      </div>
    </Modal>
  );
}
