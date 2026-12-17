import { useState } from "react";
import { Download, LogOut, Leaf, Smartphone, ShieldCheck } from "lucide-react";
import { DateTime } from "luxon";
import { useStore, liveConfigured } from "../lib/store";
import { cityName, userMessage } from "../lib/labels";
import { Modal } from "../components/Modal";
import { DisconnectSpace } from "../components/DisconnectSpace";
import { ShortcutSettings } from "../components/ShortcutSettings";
import { NotificationSettings } from "../components/NotificationSettings";
import { MemoryStorage } from "../components/MemoryStorage";
import { useNavigate } from "react-router-dom";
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
  const navigate = useNavigate();
  const store = useStore();
  const [person, setPerson] = useState({ ...store.me });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  return (
    <Modal title="설정" close={close}>
      <div className="settings">
        <div className="settings-brand">
          <Leaf size={24} />
          <strong>HAZEL</strong>
        </div>
        <form
          className="editor"
          onChange={() => setSaved(false)}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              if (!person.name.trim()) throw Error("이름을 입력해주세요.");
              if (!DateTime.now().setZone(person.timezone).isValid)
                throw Error("시간대를 다시 확인해주세요.");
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
              setError(userMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <h3>내 프로필</h3>
          <label>
            이름
            <input
              required
              maxLength={30}
              autoComplete="nickname"
              value={person.name}
              onChange={(e) => setPerson({ ...person, name: e.target.value })}
            />
          </label>
          <div className="form-row">
            <label>
              프로필 색상
              <input
                type="color"
                value={person.color}
                onChange={(e) =>
                  setPerson({ ...person, color: e.target.value })
                }
              />
            </label>
            <label>
              머리 모양
              <select
                value={person.avatar}
                onChange={(e) =>
                  setPerson({ ...person, avatar: Number(e.target.value) })
                }
              >
                <option value="0">짧은 밤색 머리</option>
                <option value="1">긴 밤색 머리</option>
                <option value="2">짧은 금빛 머리</option>
              </select>
            </label>
          </div>
          <h3>내가 있는 곳</h3>
          <label>
            도시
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
                <option key={c.city} value={c.city}>
                  {cityName(c.city)}
                </option>
              ))}
              <option value="custom">다른 도시</option>
            </select>
          </label>
          <details className="location-details">
            <summary>도시 직접 설정</summary>
            <div className="form-row">
              <label>
                도시 이름
                <input
                  required
                  maxLength={60}
                  value={person.city}
                  onChange={(e) =>
                    setPerson({ ...person, city: e.target.value })
                  }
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
                onChange={(e) =>
                  setPerson({ ...person, timezone: e.target.value })
                }
              />
            </label>
            <div className="form-row">
              <label>
                도시 위도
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
                도시 경도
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
              선택한 도시의 시간과 날씨를 보여드려요. 정확한 위치는 수집하지
              않아요.
            </small>
          </details>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button disabled={busy} className="primary">
            {busy ? "저장 중…" : saved ? "저장했어요" : "프로필 저장"}
          </button>
        </form>
        {!store.demo && (
          <section className="settings-section">
            <h3>우리의 연결</h3>
            <p>
              {store.data.people.length === 2
                ? "두 사람이 연결돼 있어요."
                : "초대 코드를 보내 상대방과 연결해보세요."}
            </p>
            <button
              className="full-button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    new URL(
                      import.meta.env.BASE_URL,
                      location.origin,
                    ).toString(),
                  );
                  setCopied(true);
                } catch {
                  setError(
                    "주소를 복사하지 못했어요. 주소창의 링크를 공유해주세요.",
                  );
                }
              }}
            >
              {copied ? "✓ 복사됨!" : "앱 주소 복사"}
            </button>
            <DisconnectSpace store={store} done={close} />
          </section>
        )}
        <section className="settings-section">
          <h3>화면</h3>
          <div className="form-row">
            <label>
              온도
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
            기기에서 ‘동작 줄이기’를 켜면 움직임을 줄여요.
          </small>
        </section>
        {!store.demo && <NotificationSettings store={store} />}
        {!store.demo && <ShortcutSettings store={store} />}
        {!store.demo && (
          <MemoryStorage
            manage={() => {
              close();
              navigate("/calendar?photos=mine");
            }}
          />
        )}
        <section className="settings-section">
          <h3>기록 보관</h3>
          <p className="connection-state">
            <ShieldCheck size={17} />
            {store.demo
              ? "이 기기에 저장"
              : `${store.data.people.length}/2명 연결됨`}
          </p>
          <p className="muted">
            {store.demo
              ? "일정은 이 기기에만 저장돼요. 다른 기기와는 공유되지 않으니, 기기를 바꾸기 전에 백업해주세요."
              : "우리 둘만 상태와 일정을 공유해요."}
          </p>
          <button
            className="full-button"
            onClick={async () => {
              try {
                await store.exportData();
              } catch (e) {
                store.setError(userMessage(e));
              }
            }}
          >
            <Download size={17} />
            기록 백업하기
          </button>
        </section>
        <section className="settings-section">
          <h3>
            <Smartphone size={16} />홈 화면에 추가
          </h3>
          <p className="muted">
            iPhone에서는 Safari의 공유 메뉴를 열고 ‘홈 화면에 추가’를
            선택해주세요.
          </p>
        </section>
        {liveConfigured && (
          <button
            className="full-button"
            onClick={async () => {
              try {
                await store.logout();
                close();
              } catch (e) {
                setError(userMessage(e));
              }
            }}
          >
            <LogOut size={17} />
            {store.demo ? "로그인하기" : "로그아웃"}
          </button>
        )}
        <label className="check-label">
          <input
            type="checkbox"
            defaultChecked={localStorage.getItem("sky-sound") === "1"}
            onChange={(e) =>
              localStorage.setItem("sky-sound", e.target.checked ? "1" : "0")
            }
          />
          별하늘 효과음
        </label>
        <div className="settings-footer">
          <span>HAZEL</span>
          <small>
            날씨 제공 ·{" "}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo
            </a>
          </small>
        </div>
      </div>
    </Modal>
  );
}
