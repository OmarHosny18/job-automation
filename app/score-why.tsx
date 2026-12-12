// Score breakdown in words. Same parts as scoreJob in lib/match.ts: skills + title bonus + junior bonus
// + unstated-years penalty. The two +3 bonuses aren't stored separately, so a lone +3 is labelled as either.
export function ScoreWhy({ score, skills, years }: { score: number; skills: number; years: number | null }) {
  const penalty = years === null ? -2 : 0;
  const bonus = score - skills - penalty;
  return (
    <p className="why">
      <span className="num">{skills}</span> {skills === 1 ? "skill" : "skills"} matched
      {bonus >= 6 ? <> · <span className="num">+3</span> relevant title · <span className="num">+3</span> says junior</>
        : bonus > 0 && <> · <span className="num">+{bonus}</span> relevant title or junior wording</>}
      {penalty !== 0 && <> · <span className="num">−2</span> years not stated</>}
    </p>
  );
}
