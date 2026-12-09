"use client";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Header from "@/components/Header";
import LoadingScreen from "@/components/LoadingScreen";
import { T } from "@/lib/i18n";
import { useApp } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { errorText } from "@/lib/error-message";
import { friendRequestErrorText } from "@/lib/social-error";

type SocialProfile = {
  username: string | null;
  display_name: string;
  discoverable: boolean;
  league_opt_in: boolean;
  streak: number;
};
type SocialFriend = {
  user_id: string;
  username: string;
  display_name: string;
  streak: number;
  weekly_xp: number;
  league_opt_in: boolean;
  is_self: boolean;
};
type FriendRequest = {
  request_id: string;
  username: string;
  display_name: string;
  incoming: boolean;
};
type SocialChallenge = {
  challenge_id: string;
  opponent_username: string;
  opponent_name: string;
  is_challenger: boolean;
  question_count: number;
  status: "pending" | "active" | "declined" | "complete";
  my_score: number | null;
  other_score: number | null;
  created_at: string;
};
type StudyGroup = {
  group_id: string;
  name: string;
  invite_code: string;
  member_count: number;
};
type GroupChallenge = {
  challenge_id: string;
  group_id: string;
  group_name: string;
  title: string;
  target_reviews: number;
  progress_reviews: number;
  starts_on: string;
  ends_on: string;
  member_count: number;
};

function typedRows<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

export default function Social() {
  const { s, ready } = useApp();
  const t = T[s.lang];
  const [socialReady, setSocialReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [discoverable, setDiscoverable] = useState(false);
  const [leagueOptIn, setLeagueOptIn] = useState(false);
  const [friendUsername, setFriendUsername] = useState("");
  const [friends, setFriends] = useState<SocialFriend[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [challenges, setChallenges] = useState<SocialChallenge[]>([]);
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [groupChallenges, setGroupChallenges] = useState<GroupChallenge[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [groupName, setGroupName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("");
  const [groupChallengeTitle, setGroupChallengeTitle] = useState("");
  const [groupChallengeTarget, setGroupChallengeTarget] = useState(100);
  const [groupChallengeDays, setGroupChallengeDays] = useState(7);

  const refresh = useCallback(async () => {
    setError("");
    if (!supabase) {
      setSignedIn(false);
      setError("Supabase is not configured. Add the required environment variables to use social features.");
      return;
    }
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session) {
      setSignedIn(false);
      return;
    }
    setSignedIn(true);
    const [profileResult, friendsResult, requestsResult, challengesResult, groupsResult, groupChallengesResult] = await Promise.all([
      supabase.rpc("get_my_social_profile"),
      supabase.rpc("get_social_friends"),
      supabase.rpc("get_friend_requests"),
      supabase.rpc("get_social_challenges"),
      supabase.rpc("get_my_study_groups"),
      supabase.rpc("get_group_challenges"),
    ]);
    if (profileResult.error) throw profileResult.error;
    if (friendsResult.error) throw friendsResult.error;
    if (requestsResult.error) throw requestsResult.error;
    if (challengesResult.error) throw challengesResult.error;
    if (groupsResult.error) throw groupsResult.error;
    if (groupChallengesResult.error) throw groupChallengesResult.error;
    const profileRows = typedRows<SocialProfile>(profileResult.data);
    const nextProfile = profileRows[0] ?? null;
    setProfile(nextProfile);
    setUsername(nextProfile?.username ?? "");
    setDisplayName(nextProfile?.display_name ?? "");
    setDiscoverable(nextProfile?.discoverable ?? false);
    setLeagueOptIn(nextProfile?.league_opt_in ?? false);
    setFriends(typedRows<SocialFriend>(friendsResult.data));
    setRequests(typedRows<FriendRequest>(requestsResult.data));
    setChallenges(typedRows<SocialChallenge>(challengesResult.data));
    const nextGroups = typedRows<StudyGroup>(groupsResult.data);
    setGroups(nextGroups);
    setSelectedGroup(current => current || nextGroups[0]?.group_id || "");
    setGroupChallenges(typedRows<GroupChallenge>(groupChallengesResult.data));
  }, []);

  useEffect(() => {
    let active = true;
    void refresh().catch(reason => {
      if (active) setError(`${t.error} ${errorText(reason)}`);
    }).finally(() => { if (active) setSocialReady(true); });
    return () => { active = false; };
  }, [refresh, t.error]);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      if (!supabase) throw new Error(t.signInForSocial);
      const { error: saveError } = await supabase.rpc("save_my_social_profile", {
        p_username: username.trim().toLowerCase(),
        p_display_name: displayName.trim(),
        p_discoverable: discoverable,
        p_league_opt_in: leagueOptIn,
      });
      if (saveError) throw saveError;
      setMessage(t.profileSaved);
      await refresh();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const sendRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      if (!supabase) throw new Error(t.signInForSocial);
      const { error: requestError } = await supabase.rpc("send_friend_request", {
        p_username: friendUsername.trim().toLowerCase(),
      });
      if (requestError) throw requestError;
      setFriendUsername("");
      setMessage(t.friendRequestSent);
      await refresh();
    } catch (reason) {
      setError(friendRequestErrorText(reason, t.friendUsernameNotFound));
    } finally {
      setBusy(false);
    }
  };

  const respond = async (requestId: string, accept: boolean) => {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      if (!supabase) throw new Error(t.signInForSocial);
      const { error: responseError } = await supabase.rpc("respond_to_friend_request", {
        p_request_id: requestId,
        p_accept: accept,
      });
      if (responseError) throw responseError;
      setMessage(accept ? t.friendAdded : t.requestDeclined);
      await refresh();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const createChallenge = async (friendId: string) => {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      if (!supabase) throw new Error(t.signInForSocial);
      const { error: challengeError } = await supabase.rpc("create_friend_challenge", {
        p_friend_user_id: friendId,
        p_question_count: 20,
      });
      if (challengeError) throw challengeError;
      setMessage(t.challengeCreated);
      await refresh();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const respondToChallenge = async (challengeId: string, accept: boolean) => {
    setBusy(true);
    setError("");
    try {
      if (!supabase) throw new Error(t.signInForSocial);
      const { error: responseError } = await supabase.rpc("respond_to_friend_challenge", {
        p_challenge_id: challengeId,
        p_accept: accept,
      });
      if (responseError) throw responseError;
      await refresh();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const createGroup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (!supabase) throw new Error(t.signInForSocial);
      const { data, error: createError } = await supabase.rpc("create_study_group", { p_name: groupName.trim() });
      if (createError) throw createError;
      const created = typedRows<{ group_id: string; invite_code: string }>(data)[0];
      setGroupName("");
      setMessage(created ? `${t.groupCreated} ${t.inviteCode}: ${created.invite_code}` : t.groupCreated);
      await refresh();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const joinGroup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (!supabase) throw new Error(t.signInForSocial);
      const { error: joinError } = await supabase.rpc("join_study_group", { p_invite_code: inviteCode.trim() });
      if (joinError) throw joinError;
      setInviteCode("");
      setMessage(t.groupJoined);
      await refresh();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const createGroupChallenge = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (!supabase) throw new Error(t.signInForSocial);
      const { error: challengeError } = await supabase.rpc("create_group_challenge", {
        p_group_id: selectedGroup,
        p_title: groupChallengeTitle.trim(),
        p_target_reviews: groupChallengeTarget,
        p_duration_days: groupChallengeDays,
      });
      if (challengeError) throw challengeError;
      setGroupChallengeTitle("");
      setMessage(t.groupChallengeCreated);
      await refresh();
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };


  if (!ready || !socialReady) return <LoadingScreen />;
  const league = friends.filter(friend => friend.league_opt_in)
    .sort((a, b) => b.weekly_xp - a.weekly_xp);
  const friendList = friends.filter(friend => !friend.is_self);
  return (
    <>
      <Header s={s} />
      <main className="page-shell social-page">
        <section className="page-intro compact-intro">
          <p className="eyebrow">{t.social}</p>
          <h1>{t.friendsAndLeague}</h1>
          <p className="muted">{t.socialPrivacyHint}</p>
        </section>
        {error && <p className="notice error-notice" role="alert">{error}</p>}
        {message && <p className="notice success-notice" role="status">{message}</p>}
        {!signedIn ? <section className="panel social-signin">
          <h2>{t.signInForSocial}</h2>
          <Link className="btn on" href="/login">{t.login}</Link>
        </section> : <>
          <div className="social-layout">
            <section className="panel social-profile-panel">
              <div className="section-heading"><div><p className="eyebrow">{t.social}</p><h2>{t.yourProfile}</h2></div></div>
              <form className="social-profile-form" onSubmit={saveProfile}>
                <label>{t.username}
                  <span className="username-input"><span>@</span><input value={username} required minLength={3} maxLength={20}
                    pattern="[a-zA-Z0-9_]{3,20}" autoComplete="username" onChange={event => setUsername(event.target.value)} /></span>
                  <small>{t.usernameHint}</small>
                </label>
                <label>{t.displayName}
                  <input value={displayName} maxLength={40} onChange={event => setDisplayName(event.target.value)} />
                </label>
                <label className="social-toggle">
                  <input type="checkbox" checked={discoverable} onChange={event => setDiscoverable(event.target.checked)} />
                  <span><strong>{t.discoverableProfile}</strong><small>{t.discoverableHint}</small></span>
                </label>
                <label className="social-toggle">
                  <input type="checkbox" checked={leagueOptIn} onChange={event => setLeagueOptIn(event.target.checked)} />
                  <span><strong>{t.joinLeague}</strong><small>{t.leagueOptInHint}</small></span>
                </label>
                <button className="btn on" disabled={busy}>{busy ? "…" : t.saveProfile}</button>
                <p className="muted small-text">{profile?.streak ?? 0} 🔥 · {t.streak}</p>
              </form>
            </section>

            <section className="panel add-friend-panel">
              <div className="section-heading"><div><p className="eyebrow">{t.friends}</p><h2>{t.addFriend}</h2></div></div>
              <p className="muted">{t.exactUsernameHint}</p>
              <form className="add-friend-form" onSubmit={sendRequest}>
                <label htmlFor="friend-username">{t.username}</label>
                <div><input id="friend-username" value={friendUsername} required onChange={event => setFriendUsername(event.target.value)} />
                  <button className="btn on" disabled={busy}>{t.sendFriendRequest}</button></div>
              </form>
              <div className="friend-requests">
                <h3>{t.friendRequests}</h3>
                {requests.length ? requests.map(request => <article className="friend-row" key={request.request_id}>
                  <div><strong>{request.display_name}</strong><small>@{request.username}</small></div>
                  {request.incoming ? <div className="friend-actions">
                    <button disabled={busy} onClick={() => void respond(request.request_id, true)}>{t.accept}</button>
                    <button disabled={busy} onClick={() => void respond(request.request_id, false)}>{t.decline}</button>
                  </div> : <span className="pending-label">{t.pending}</span>}
                </article>) : <p className="muted small-text">{t.noRequests}</p>}
              </div>
            </section>
          </div>

          <section className="panel friends-panel">
            <div className="section-heading">
              <div><p className="eyebrow">{t.social}</p><h2>{t.weeklyLeague}</h2></div>
              <span className="level-count">{t.optionalLeague}</span>
            </div>
            {!league.length ? <p className="muted">{t.noLeagueEntries}</p> : <div className="friend-leaderboard">
              {league.map((friend, index) => <article className={`leaderboard-row ${friend.is_self ? "leaderboard-self" : ""}`} key={friend.user_id}>
                <span className="leaderboard-rank">{index + 1}</span>
                <div className="leaderboard-person">
                  <strong>{friend.display_name}{friend.is_self ? ` · ${t.you}` : ""}</strong>
                  <small>@{friend.username} · {friend.streak} 🔥</small>
                </div>
                <strong className="leaderboard-xp">{friend.weekly_xp} {t.weeklyXp}</strong>
              </article>)}
            </div>}
          </section>

          <section className="panel friends-panel">
            <div className="section-heading"><div><p className="eyebrow">{t.friends}</p><h2>{t.friendsStreaks}</h2></div>
              <span className="level-count">{friendList.length}</span></div>
            {friendList.length ? <div className="friend-list">
              {friendList.map(friend => <article className="friend-row" key={friend.user_id}>
                <div><strong>{friend.display_name}</strong><small>@{friend.username}</small></div>
                <div className="friend-actions">
                  <span className="friend-streak">{friend.streak} 🔥</span>
                  <button disabled={busy} onClick={() => void createChallenge(friend.user_id)}>{t.challengeFriend}</button>
                </div>
              </article>)}
            </div> : <p className="muted">{t.noFriends}</p>}
          </section>

          <section className="panel friends-panel">
            <div className="section-heading"><div><p className="eyebrow">{t.friends}</p><h2>{t.friendChallenges}</h2></div></div>
            {challenges.length ? <div className="challenge-list">
              {challenges.map(challenge => {
                const submitted = challenge.my_score !== null;
                let result = "";
                if (challenge.status === "complete" && challenge.my_score !== null && challenge.other_score !== null) {
                  const mine = challenge.my_score / challenge.question_count;
                  const theirs = challenge.other_score / challenge.question_count;
                  result = mine === theirs ? t.challengeTie : mine > theirs ? t.challengeWon : t.challengeLost;
                }
                return <article className="challenge-row" key={challenge.challenge_id}>
                  <div className="challenge-description">
                    <strong>{t.challengeOpponent.replace("{name}", challenge.opponent_name)}</strong>
                    <small>{challenge.question_count} {t.questions} · {challenge.status === "complete" ? result : challenge.status === "declined" ? t.challengeDeclined : challenge.status === "pending" ? challenge.is_challenger ? t.challengeWaiting : t.challengeReceived : submitted ? t.challengeWaitingForFriend : t.challengeReady}</small>
                    {challenge.status === "complete" && challenge.my_score !== null && challenge.other_score !== null
                      && <small>{t.you}: {challenge.my_score}/{challenge.question_count} · {challenge.opponent_name}: {challenge.other_score}/{challenge.question_count}</small>}
                  </div>
                  {challenge.status === "pending" && !challenge.is_challenger
                    ? <div className="friend-actions">
                      <button disabled={busy} onClick={() => void respondToChallenge(challenge.challenge_id, true)}>{t.accept}</button>
                      <button disabled={busy} onClick={() => void respondToChallenge(challenge.challenge_id, false)}>{t.decline}</button>
                    </div>
                    : challenge.status === "active" && !submitted
                      ? <Link className="btn on challenge-start" href={`/quiz?mode=meaning&count=${challenge.question_count}&challenge=${challenge.challenge_id}`}>{t.challengeStart}</Link>
                      : null}
                </article>;
              })}
            </div> : <p className="muted">{t.noChallenges}</p>}
          </section>
          <section className="panel study-groups-panel">
            <div className="section-heading"><div><p className="eyebrow">{t.social}</p><h2>{t.studyGroups}</h2></div></div>
            <div className="group-forms">
              <form onSubmit={createGroup}>
                <label htmlFor="group-name">{t.groupName}</label>
                <div><input id="group-name" value={groupName} maxLength={48} required onChange={event => setGroupName(event.target.value)} />
                  <button className="btn on" disabled={busy}>{t.createGroup}</button></div>
              </form>
              <form onSubmit={joinGroup}>
                <label htmlFor="group-code">{t.inviteCode}</label>
                <div><input id="group-code" value={inviteCode} required onChange={event => setInviteCode(event.target.value)} />
                  <button className="btn" disabled={busy}>{t.joinGroup}</button></div>
              </form>
            </div>
            {groups.length ? <div className="study-group-list">
              {groups.map(group => <article className="study-group-row" key={group.group_id}>
                <div><strong>{group.name}</strong><small>{group.member_count} {t.members} · {t.inviteCode}: <bdi>{group.invite_code}</bdi></small></div>
              </article>)}
            </div> : <p className="muted small-text">{t.noGroups}</p>}
            {groups.length > 0 && <form className="group-challenge-form" onSubmit={createGroupChallenge}>
              <h3>{t.createCommunityChallenge}</h3>
              <label>{t.studyGroup}
                <select value={selectedGroup} onChange={event => setSelectedGroup(event.target.value)}>
                  {groups.map(group => <option key={group.group_id} value={group.group_id}>{group.name}</option>)}
                </select>
              </label>
              <label>{t.challengeTitle}
                <input value={groupChallengeTitle} required maxLength={64} minLength={3}
                  onChange={event => setGroupChallengeTitle(event.target.value)} />
              </label>
              <div className="group-challenge-inputs">
                <label>{t.reviewGoal}<input type="number" min={10} max={10000} value={groupChallengeTarget}
                  onChange={event => setGroupChallengeTarget(Number(event.target.value))} /></label>
                <label>{t.durationDays}<input type="number" min={1} max={30} value={groupChallengeDays}
                  onChange={event => setGroupChallengeDays(Number(event.target.value))} /></label>
              </div>
              <button className="btn on" disabled={busy}>{t.createCommunityChallenge}</button>
            </form>}
          </section>

          <section className="panel friends-panel">
            <div className="section-heading"><div><p className="eyebrow">{t.studyGroups}</p><h2>{t.communityChallenges}</h2></div></div>
            {groupChallenges.length ? <div className="group-challenge-list">
              {groupChallenges.map(challenge => {
                const progress = Math.min(challenge.target_reviews, challenge.progress_reviews);
                const percent = Math.round(progress / challenge.target_reviews * 100);
                return <article className="group-challenge-row" key={challenge.challenge_id}>
                  <div className="section-heading">
                    <div><strong>{challenge.title}</strong><small>{challenge.group_name} · {challenge.member_count} {t.members}</small></div>
                    <span>{progress}/{challenge.target_reviews}</span>
                  </div>
                  <div className="progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                    <i style={{ width: `${percent}%` }} />
                  </div>
                  <small className="muted">{t.endsOn}: {challenge.ends_on}</small>
                </article>;
              })}
            </div> : <p className="muted">{t.noGroupChallenges}</p>}
          </section>
        </>}
      </main>
    </>
  );
}
