# HAZEL 그래픽

원본 방 에셋: `public/assets/hazel-room.png`, RGBA 1536×1024. HAZEL을 위해 내장 ImageGen으로 생성했습니다. 외부 게임 그래픽을 복사하거나 스크랩한 에셋이 아닙니다. 현재 원화는 코드에서 384×256 논리 공간, 768×512 캔버스에 nearest-neighbor로 표시합니다.

생성 프롬프트: polished original 16-bit pixel art, 45-degree 2:1 isometric dollhouse cutaway, cream plaster, walnut plank floor, sage and dusty rose, bed with duvet and pillows, bedside lamp, large curtained window, computer desk, sage sofa, bookcase, television, dining table, plants, open central rug, no people/text/watermarks, transparent exterior. 실제 생성에 사용한 상세 지시를 요약한 문구입니다.

고정된 구조와 가구를 매 상태마다 교체하지 않습니다. 창문 pane polygon 마스크 내부에서 하늘·단순 도시 실루엣·비·눈을 별도로 그립니다. 모니터, 국소 조명, 아바타·식사 소품·수면 z·작은 하트는 Canvas로 합성합니다. 상태별 Anchor와 Waypoint graph, 책상 앞 가림 마스크가 있습니다.

현재 아바타는 코드로 그리는 작은 픽셀 캐릭터이며, 전문 제작된 방향별 PNG 스프라이트 시트가 아닙니다. 가구 전체의 범용 depth sorting, 16방향 걷기, 모든 앉기/눕기 전환의 정교한 가림은 후속 그래픽 개선 범위입니다. 한정된 책상 가림 마스크를 전체 깊이 정렬 엔진이라고 보고하지 않습니다. 창문 실루엣도 실제 도시별 랜드마크 에셋으로 구분되어 있지 않습니다.

앱 아이콘은 직접 작성한 `public/icon.svg`에서 192/512 PNG로 렌더했습니다. 본문 폰트는 Noto Sans KR, 숫자는 DM Sans, 로고는 Silkscreen을 사용하며 시스템 폰트 fallback이 있습니다. Google Fonts 연결이 실패해도 기본 UI는 유지됩니다.
