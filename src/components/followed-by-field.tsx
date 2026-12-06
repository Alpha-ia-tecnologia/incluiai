import { OBJECTIVE_FOLLOWER, OBJECTIVE_FOLLOWERS } from "@/lib/scale";
import { choiceCls, labelCls } from "@/components/form-styles";

/** Quem acompanha o objetivo: o AEE, a sala comum ou os dois (o padrão, porque o plano é da equipe). */
export function FollowedByField({ defaultValue = "ambos", className = "" }: { defaultValue?: string; className?: string }) {
  return (
    <fieldset className={`min-w-0 ${className}`}>
      <legend className={labelCls}>Quem acompanha</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {OBJECTIVE_FOLLOWERS.map((value) => (
          <label key={value} className={choiceCls}>
            <input type="radio" id={`acompanha-${value}`} name="followedBy" value={value} defaultChecked={value === defaultValue} className="size-4 shrink-0 accent-[var(--brand)]" />
            {OBJECTIVE_FOLLOWER[value].label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
