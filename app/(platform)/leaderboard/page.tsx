"use client";

import { useEffect, useState } from "react";
import { Trophy, Medal, Search } from "lucide-react";
import { getLeaderboard } from "@/lib/api-client";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers/auth-provider";

interface LeaderboardUser {
  userId: string;
  name: string;
  totalScore: number;
  totalQuizzes: number;
  avgAccuracy: number;
  level: number;
  rank: number;
}

export default function LeaderboardPage() {
  const { user: currentUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<LeaderboardUser[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [fetchError, setFetchError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function fetchLeaderboard() {
      setFetchError(false);
      setLoading(true);
      try {
        const data = await getLeaderboard();
        if (!cancelled) {
          const rankedData = data.map((u, i) => ({
            ...u,
            rank: i + 1,
          })) as LeaderboardUser[];
          setUsers(rankedData);
        }
      } catch {
        if (!cancelled) setFetchError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchLeaderboard();
    return () => { cancelled = true; };
  }, []);

  const filteredUsers = users.filter((u) =>
    u.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const topThree = users.slice(0, 3);

  const myRank = users.find(player => player.userId === currentUser?.uid)?.rank;

  return (
    <div className="learner-page leaderboard-page">
      <header className="ranking-header">
        <div><p className="page-kicker"><Trophy size={16} aria-hidden="true" /> Last 7 days</p>
          <h1 className="page-title">Leaderboard</h1>
          <p className="page-intro">Standings by total quiz score over the past week.</p>
        </div>
        {myRank && <p className="personal-rank">Your rank <strong>#{myRank}</strong></p>}
      </header>
      {loading ? (
        <div className="leaders-grid" aria-label="Loading standings" aria-busy="true">
          {[1, 2, 3].map(n => <Skeleton key={n} className="h-36 rounded-2xl" />)}
        </div>
      ) : fetchError || !users.length ? (
        <section className="learner-panel status-panel" role={fetchError ? "alert" : "status"}>
          <Trophy size={30} aria-hidden="true" />
          <h2 className="panel-heading">{fetchError ? "Standings unavailable" : "No scores yet"}</h2>
          <p>{fetchError ? "We couldn’t load this week’s scores. Please try again." : "Complete a quiz to record a score for this week."}</p>
          {fetchError && <button className="study-button" onClick={() => window.location.reload()}>Retry</button>}
        </section>
      ) : (
        <>
          <ol className="leaders-grid" aria-label="Top three players">
            {topThree.map(player => (
              <li key={player.userId} className="leader-card" data-rank={player.rank}>
                <div className="leader-rank">{player.rank === 1 ? <Trophy size={18} /> : <Medal size={18} />}Rank {player.rank}</div>
                <h2>{player.name}</h2>
                <p><strong>{player.totalScore.toLocaleString()}</strong> points <span>· Level {player.level}</span></p>
              </li>
            ))}
          </ol>
          <section className="learner-panel standings" aria-labelledby="standings-heading">
            <div className="standings-toolbar">
              <h2 id="standings-heading" className="panel-heading">Weekly standings</h2>
              <label className="ranking-search"><Search size={17} aria-hidden="true" />
                <span className="sr-only">Search players</span>
                <input type="search" placeholder="Search players" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
              </label>
            </div>
            <table aria-label="Leaderboard standings">
              <thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Score</th><th scope="col">Accuracy</th></tr></thead>
              <tbody>
                {filteredUsers.map(player => (
                  <tr key={player.userId} data-current={player.userId === currentUser?.uid}>
                    <td>#{player.rank}</td>
                    <td><strong>{player.name}</strong>{player.userId === currentUser?.uid && <span className="rank-you">You</span>}
                      <small>Level {player.level}</small></td>
                    <td>{player.totalScore.toLocaleString()}<small>{player.totalQuizzes} {player.totalQuizzes === 1 ? "quiz" : "quizzes"}</small></td>
                    <td>{player.avgAccuracy}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filteredUsers.length && <p className="ranking-empty" role="status">No players match “{searchTerm}”.</p>}
          </section>
        </>
      )}
    </div>
  );
}
