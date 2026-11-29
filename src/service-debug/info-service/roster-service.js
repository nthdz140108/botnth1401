const PROFILE_BATCH_SIZE = 500;
function memberUid(value) {
  const raw = value && typeof value === "object"
    ? value.id ?? value.uid ?? value.userId
    : value;
  if (raw == null) return "";
  const uid = String(raw).trim().replace(/_\d+$/, "");
  return /^\d+$/.test(uid) && uid !== "0" ? uid : "";
}

function profileName(profile) {
  return String(profile?.displayName || profile?.dName || profile?.zaloName || profile?.name || "").trim();
}

export function readRoster(response, threadId) {
  // Keep real creator/admin metadata separate from member enumeration.
  const info = response?.gridInfoMap ? response.gridInfoMap[threadId] : response;
  if (!info || typeof info !== "object" || (info.groupId && String(info.groupId) !== threadId)) {
    throw new Error("Group information is unavailable");
  }
  for (const key of ["memVerList", "memberIds", "currentMems", "adminIds", "admins"]) {
    if (info[key] != null && !Array.isArray(info[key])) throw new Error("Invalid group member list");
  }
  const members = new Map();
  const add = (entry, versioned = false) => {
    const uid = memberUid(entry);
    if (!uid) return;
    const member = members.get(uid) || { uid, reference: `${uid}_0`, name: "" };
    if (versioned && typeof entry === "string") member.reference = entry;
    member.name ||= profileName(entry);
    members.set(uid, member);
  };
  for (const entry of info.memVerList || []) add(entry, true);
  for (const entry of info.memberIds || []) add(entry);
  const detailedUids = [...members.keys()];
  for (const entry of info.currentMems || []) add(entry);
  add(info.creatorId);
  for (const entry of info.adminIds || []) add(entry);
  for (const entry of info.admins || []) add(entry);
  const total = info.totalMember == null || info.totalMember === "" ? NaN : Number(info.totalMember);
  return {
    name: String(info.name || threadId),
    members: [...members.values()],
    total: Number.isSafeInteger(total) && total >= 0 ? total : null,
    hasMore: Number(info.hasMoreMember) === 1,
    hasMoreKnown: info.hasMoreMember != null && [0, 1].includes(Number(info.hasMoreMember)),
    hasDetailedList: Array.isArray(info.memberIds) || Array.isArray(info.memVerList),
    detailedUids,
    hiddenMembers: [info.setting, info.settings, info].some(settings =>
      Number(settings?.lockViewMember) === 1 || Number(settings?.hideMembers) === 1),
    detailedFetched: false,
    detailedComplete: false,
    creatorId: memberUid(info.creatorId),
    adminIds: new Set([...(info.adminIds || []), ...(info.admins || [])].map(memberUid).filter(Boolean)),
  };
}

export async function completeRoster(api, threadId, roster, { onError } = {}) {
  // Hidden-group metadata can describe only admins while reporting a matching
  // cached total. Only the detailed member endpoint can verify that roster.
  if (roster.hiddenMembers) roster.hasMore = true;
  if (typeof api.getGroupInfoV2 !== "function" || (!roster.hiddenMembers && !roster.hasMore && roster.total !== null && roster.members.length === roster.total)) return roster;
  const members = new Map(roster.members.map((member) => [member.uid, member]));
  const detailedUids = new Set();
  let detailedTotal = null;
  const seenPages = new Set();
  for (let mpage = 1; mpage <= 1000; mpage++) {
    try {
      // getmg-v2 can return only owner/deputies/self for hidden communities,
      // while getgi/v2 supplies the full memberIds independently of currentMems.
      const page = readRoster(await api.getGroupInfoV2(threadId, { mpage, mcount: 100 }), threadId);
      roster.hiddenMembers ||= page.hiddenMembers;
      if (roster.hiddenMembers && !page.hasDetailedList) break;
      roster.detailedFetched = true;
      for (const uid of page.detailedUids) detailedUids.add(uid);
      detailedTotal = page.total ?? detailedTotal;
      const pageKey = page.members.map((member) => member.uid).sort().join(",");
      if (seenPages.has(pageKey)) break;
      seenPages.add(pageKey);
      for (const member of page.members) {
        const existing = members.get(member.uid);
        if (existing) existing.name ||= member.name;
        else members.set(member.uid, member);
      }
      roster.total = roster.hiddenMembers ? detailedTotal : page.total ?? roster.total;
      // Some getgi/v2 responses omit hasMoreMember. Keep reading when the
      // server's total still exceeds the unique members already collected.
      const count = roster.hiddenMembers ? detailedUids.size : members.size;
      roster.hasMore = page.hasMore || (roster.total !== null && count < roster.total)
        || (roster.hiddenMembers && roster.total === null && !page.hasMoreKnown);
      roster.detailedComplete = !roster.hasMore && (roster.total === null
        ? page.hasMoreKnown : count === roster.total);
      if (!roster.hasMore || (roster.hiddenMembers ? page.detailedUids.length === 0 : page.members.length === 0)) break;
    } catch (error) {
      onError?.(error);
      // Preserve known members and show an explicit partial count on failure.
      break;
    }
  }
  roster.detailedCount = detailedUids.size;
  roster.members = [...members.values()].filter(member =>
    !roster.hiddenMembers || !roster.detailedFetched || detailedUids.has(member.uid));
  return roster;
}

export async function loadProfileNames(api, members, { onError } = {}) {
  if (typeof api.getGroupMembers !== "function") return;
  for (let offset = 0; offset < members.length; offset += PROFILE_BATCH_SIZE) {
    const batch = members.slice(offset, offset + PROFILE_BATCH_SIZE);
    try {
      const result = await api.getGroupMembers(batch.map((member) => member.reference));
      const profiles = new Map(Object.entries(result?.profiles || {}).map(([key, profile]) => [
        memberUid(profile) || memberUid(key), profile,
      ]));
      for (const member of batch) {
        member.name = profileName(profiles.get(member.uid)) || member.name;
      }
    } catch (error) {
      onError?.(error);
      // A denied/missing profile must not remove an otherwise known member UID.
    }
  }
}

export async function loadGroupRoster(api, threadId, { onError, onProfileError } = {}) {
  const id = String(threadId);
  const roster = readRoster(await api.getGroupInfo(id), id);
  await completeRoster(api, id, roster, { onError });
  await loadProfileNames(api, roster.members, { onError: onProfileError });
  return roster;
}

export async function scanRoster(api, threadId) {
 const roster = await loadGroupRoster(api, threadId);
 return {group_id:String(threadId),name:roster.name,members:roster.members,total:roster.total,completeness:roster.total===null?'unknown':roster.total===roster.members.length&&!roster.hasMore?'full':'partial',scanned_at:new Date().toISOString()};
}
