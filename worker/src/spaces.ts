import {
  FirestoreGateway,
  failure,
  str,
  list,
  timestamp,
  nil,
  text,
  strings,
  digest,
  type Document,
  type Fields,
} from "./firebase";
export const INVITE_TTL = 24 * 60 * 60 * 1000;
const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export function normalizeCode(code: unknown) {
  if (typeof code !== "string") throw failure(400, "초대 코드를 입력해주세요.");
  const value = code.toUpperCase().replace(/[\s-]/g, "");
  if (value.length !== 20 || [...value].some((c) => !alphabet.includes(c)))
    throw failure(400, "초대 코드를 다시 확인해주세요.");
  return value;
}
function inviteCode() {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(20)),
    (v) => alphabet[v & 31],
  ).join("");
}
const cities = {
  Seoul: {
    country: "South Korea",
    timezone: "Asia/Seoul",
    latitude: 37.5665,
    longitude: 126.978,
  },
  "New York": {
    country: "United States",
    timezone: "America/New_York",
    latitude: 40.7128,
    longitude: -74.006,
  },
};
export function profileInput(body: Record<string, unknown>) {
  if (
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.trim().length > 30
  )
    throw failure(400, "이름을 30자 이내로 입력해주세요.");
  if (typeof body.city !== "string" || !Object.hasOwn(cities, body.city))
    throw failure(400, "도시를 선택해주세요.");
  return { name: body.name.trim(), city: body.city as keyof typeof cities };
}
function profile(
  input: ReturnType<typeof profileInput>,
  second = false,
): Fields {
  const city = cities[input.city];
  return {
    name: str(input.name),
    city: str(input.city),
    country: str(city.country),
    timezone: str(city.timezone),
    latitude: { doubleValue: city.latitude } as Fields[string],
    longitude: { doubleValue: city.longitude } as Fields[string],
    color: str(second ? "#b9828b" : "#7890a4"),
    avatar: { integerValue: second ? "1" : "0" },
    activity: str("idle"),
    callAvailable: { booleanValue: false },
    availableUntil: nil,
    message: str(""),
  };
}
export type Invite = { code: string; expiresAt: string };
export class Spaces {
  constructor(readonly db: FirestoreGateway) {}
  async membership(uid: string) {
    const own = await this.db.get(`userSpaces/${uid}`);
    const coupleId = text(own, "coupleId");
    if (!coupleId || !/^[a-f0-9]{32}$/.test(coupleId))
      throw failure(403, "먼저 상대방과 연결해주세요.");
    const pair = await this.db.get(`couples/${coupleId}`);
    const members = strings(pair, "memberIds");
    if (members.length < 1 || members.length > 2 || !members.includes(uid))
      throw failure(403, "이 공간에 접근할 수 없어요.");
    return { coupleId, members, pair };
  }
  async create(uid: string, body: Record<string, unknown>) {
    const input = profileInput(body);
    const coupleId = crypto.randomUUID().replaceAll("-", "");
    const code = inviteCode(),
      hash = await digest(code),
      expiresAt = Date.now() + INVITE_TTL;
    return this.db.transact(async (tx) => {
      if (await this.db.get(`userSpaces/${uid}`, tx))
        throw failure(409, "이미 연결된 공간이 있어요.");
      return {
        writes: [
          this.db.write(
            `userSpaces/${uid}`,
            { coupleId: str(coupleId) },
            { create: true, serverTimes: ["createdAt"] },
          ),
          this.db.write(
            `couples/${coupleId}`,
            {
              ownerId: str(uid),
              memberIds: list([uid]),
              activeInviteHash: str(hash),
            },
            { create: true, serverTimes: ["createdAt"] },
          ),
          this.db.write(`couples/${coupleId}/members/${uid}`, profile(input), {
            create: true,
            serverTimes: ["statusUpdatedAt", "serverUpdatedAt"],
          }),
          this.db.write(
            `invitations/${hash}`,
            {
              coupleId: str(coupleId),
              createdBy: str(uid),
              expiresAt: timestamp(expiresAt),
              consumedBy: nil,
              revokedAt: nil,
            },
            { create: true, serverTimes: ["createdAt"] },
          ),
        ],
        result: {
          coupleId,
          invite: {
            code: code.match(/.{5}/g)!.join("-"),
            expiresAt: new Date(expiresAt).toISOString(),
          },
        },
      };
    });
  }
  async disconnect(uid: string, expectedId: unknown) {
    if (typeof expectedId !== "string" || !/^[a-f0-9]{32}$/.test(expectedId))
      throw failure(400, "연결된 공간을 다시 확인해주세요.");
    return this.db.transact(async (tx) => {
      const own = await this.db.get(`userSpaces/${uid}`, tx);
      if (text(own, "coupleId") !== expectedId)
        throw failure(409, "연결이 바뀌었어요. 화면을 새로 열어주세요.");
      const pair = await this.db.get(`couples/${expectedId}`, tx);
      const members = strings(pair, "memberIds");
      if (!members.includes(uid) || members.length > 2)
        throw failure(403, "이 공간에 접근할 수 없어요.");
      for (const member of members) {
        const mapping =
          member === uid ? own : await this.db.get(`userSpaces/${member}`, tx);
        if (text(mapping, "coupleId") !== expectedId)
          throw failure(409, "연결을 확인하지 못했어요. 다시 시도해주세요.");
      }
      const hash = text(pair, "activeInviteHash");
      const invitation = hash
        ? await this.db.get(`invitations/${hash}`, tx)
        : undefined;
      return {
        writes: [
          ...members.map((member) => ({
            delete: this.db.name(`userSpaces/${member}`),
          })),
          this.db.write(
            `couples/${expectedId}`,
            { memberIds: list([]), activeInviteHash: nil },
            {
              mask: ["memberIds", "activeInviteHash"],
              serverTimes: ["disconnectedAt"],
            },
          ),
          ...(invitation
            ? [
                this.db.write(
                  `invitations/${hash}`,
                  {},
                  { mask: [], serverTimes: ["revokedAt"] },
                ),
              ]
            : []),
        ],
        result: { disconnected: true },
      };
    });
  }
  async invite(uid: string) {
    const code = inviteCode(),
      hash = await digest(code),
      expiresAt = Date.now() + INVITE_TTL;
    return this.db.transact(async (tx) => {
      const own = await this.db.get(`userSpaces/${uid}`, tx),
        coupleId = text(own, "coupleId");
      if (!coupleId) throw failure(403, "먼저 공간을 만들어주세요.");
      const pair = await this.db.get(`couples/${coupleId}`, tx);
      const members = strings(pair, "memberIds");
      if (members.length !== 1 || members[0] !== uid)
        throw failure(409, "이미 두 사람이 연결돼 있어요.");
      const previous = text(pair, "activeInviteHash");
      const old = previous
        ? await this.db.get(`invitations/${previous}`, tx)
        : undefined;
      return {
        writes: [
          ...(old
            ? [
                this.db.write(
                  `invitations/${previous}`,
                  {},
                  { mask: [], serverTimes: ["revokedAt"] },
                ),
              ]
            : []),
          this.db.write(
            `couples/${coupleId}`,
            { activeInviteHash: str(hash) },
            { mask: ["activeInviteHash"] },
          ),
          this.db.write(
            `invitations/${hash}`,
            {
              coupleId: str(coupleId),
              createdBy: str(uid),
              expiresAt: timestamp(expiresAt),
              consumedBy: nil,
              revokedAt: nil,
            },
            { create: true, serverTimes: ["createdAt"] },
          ),
        ],
        result: {
          coupleId,
          invite: {
            code: code.match(/.{5}/g)!.join("-"),
            expiresAt: new Date(expiresAt).toISOString(),
          },
        },
      };
    });
  }
  async accept(uid: string, body: Record<string, unknown>) {
    const input = profileInput(body),
      code = normalizeCode(body.code),
      hash = await digest(code);
    return this.db.transact(async (tx) => {
      const own = await this.db.get(`userSpaces/${uid}`, tx);
      if (own) throw failure(409, "이미 연결된 공간이 있어요.");
      const invitation = await this.db.get(`invitations/${hash}`, tx);
      if (!invitation) throw failure(404, "초대 코드를 다시 확인해주세요.");
      if (text(invitation, "consumedBy"))
        throw failure(409, "이미 사용한 초대 코드예요.");
      if (invitation.fields.revokedAt?.timestampValue)
        throw failure(410, "새 초대 코드로 다시 연결해주세요.");
      if (
        !(
          Date.parse(invitation.fields.expiresAt?.timestampValue || "") >
          Date.now()
        )
      )
        throw failure(410, "초대 코드가 만료됐어요. 새 코드를 받아주세요.");
      const coupleId = text(invitation, "coupleId");
      if (!coupleId) throw failure(404, "초대 코드를 다시 확인해주세요.");
      const pair = await this.db.get(`couples/${coupleId}`, tx),
        members = strings(pair, "memberIds");
      if (members.includes(uid))
        throw failure(409, "내가 만든 초대 코드예요. 상대방에게 공유해주세요.");
      if (
        members.length !== 1 ||
        text(pair, "activeInviteHash") !== hash ||
        text(invitation, "createdBy") !== members[0]
      )
        throw failure(409, "이미 연결됐거나 사용할 수 없는 초대예요.");
      return {
        writes: [
          this.db.write(
            `couples/${coupleId}`,
            { memberIds: list([...members, uid]), activeInviteHash: nil },
            { mask: ["memberIds", "activeInviteHash"] },
          ),
          this.db.write(
            `invitations/${hash}`,
            { consumedBy: str(uid) },
            { mask: ["consumedBy"], serverTimes: ["consumedAt"] },
          ),
          this.db.write(
            `userSpaces/${uid}`,
            { coupleId: str(coupleId) },
            { create: true, serverTimes: ["createdAt"] },
          ),
          this.db.write(
            `couples/${coupleId}/members/${uid}`,
            profile(input, true),
            {
              create: true,
              serverTimes: ["statusUpdatedAt", "serverUpdatedAt"],
            },
          ),
        ],
        result: { coupleId },
      };
    });
  }
}
