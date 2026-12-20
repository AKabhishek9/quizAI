"use client";

import { useEffect, useState } from "react";
import { Trophy, Medal, Search } from "lucide-react";
import { getLeaderboard } from "@/lib/api-client";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/components/providers/auth-provider";

import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Pagination } from "@/components/shared/pagination";

export default function LeaderboardPage() {
  const { user: currentUser } = useAuth();
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timeout = setTimeout(() => {
      setPage(1);
      setSearch(searchTerm.trim());
    }, 250);
    return () => clearTimeout(timeout);
  }, [searchTerm]);

  const standings = useQuery({
    queryKey: ["leaderboard", currentUser?.uid, page, search],
    queryFn: () => getLeaderboard(page, search),
    enabled: !!currentUser,
    placeholderData: keepPreviousData,
  });
  const topThree = standings.data?.leaders ?? [];
  const myRank = standings.data?.myRank;
  const filteredUsers = standings.data?.items ?? [];
  const fetchError = standings.isError;

  return (
    <div className="learner-page leaderboard-page">
      <header className="ranking-header">
        <div><p className="page-kicker"><Trophy size={16} aria-hidden="true" /> Last 7 days</p>
          <h1 className="page-title">Leaderboard</h1>
          <p className="page-intro">Standings by total quiz score over the past week.</p>
        </div>
        {standings.data && <p className="personal-rank">Your rank <strong>{myRank ? `#${myRank}` : "Unranked"}</strong></p>}
      </header>
      {standings.isPending ? (
        <div className="leaders-grid" aria-label="Loading standings" aria-busy="true">
          {[1, 2, 3].map(n => <Skeleton key={n} className="h-36 rounded-2xl" />)}
        </div>
      ) : fetchError || !topThree.length ? (
        <section className="learner-panel status-panel" role={fetchError ? "alert" : "status"}>
          <Trophy size={30} aria-hidden="true" />
          <h2 className="panel-heading">{fetchError ? "Standings unavailable" : "No scores yet"}</h2>
          <p>{fetchError ? "We couldn’t load this week’s scores. Please try again." : "Complete a quiz to record a score for this week."}</p>
          {fetchError && <button className="study-button" onClick={() => standings.refetch()}>Retry</button>}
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
                <input type="search" maxLength={80} placeholder="Search all players" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
              </label>
            </div>
            <table aria-label="Leaderboard standings" aria-busy={standings.isFetching}>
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
            {!filteredUsers.length && <p className="ranking-empty" role="status">No players match “{search}”.</p>}
            {standings.data && <Pagination label="Weekly standings" data={standings.data} onChange={setPage} />}
          </section>
        </>
      )}
    </div>
  );
}
