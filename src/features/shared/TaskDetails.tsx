import type { Difficulty, PlannedTask } from "../../domain/schemas";

const DIFFICULTY_COLOR: Record<Difficulty, string> = {
  easy: "text-leaf-ink",
  medium: "text-sunny-ink",
  hard: "text-coral-ink",
};

function kindLabel(task: PlannedTask): string {
  return task.kind === "exam" ? "Self-check" : task.kind;
}

export function TaskDetails({
  task,
  complete = false,
  flat = false,
  showTitle = true,
  showEstimate = true,
}: {
  task: PlannedTask;
  complete?: boolean;
  flat?: boolean;
  showTitle?: boolean;
  showEstimate?: boolean;
}) {
  return (
    <section className={flat ? "task-details" : "card"}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className={`chip ${DIFFICULTY_COLOR[task.difficulty]}`}>
            {task.difficulty} · {kindLabel(task)}
          </span>
          {showTitle && (
            <h2 className="mt-1 font-display text-[20px] leading-tight font-bold text-heading">
              {task.title}
            </h2>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {showEstimate && task.kind !== "exam" && (
            <span className="chip text-muted">{task.estMinutes} min</span>
          )}
          {complete && <span className="chip chip-done">Done</span>}
        </div>
      </div>

      <TaskSection title="Objectives" items={task.objectives} flat={flat} />
      <TaskSection title="Steps" items={task.steps} ordered flat={flat} />

      {task.kind === "project" && (
        <>
          <TaskSection title="Project brief" items={[task.spec.brief]} flat={flat} />
          <TaskSection title="Deliverables" items={task.spec.deliverables} flat={flat} />
          <TaskSection title="Requirements" items={task.spec.requirements} flat={flat} />
          <TaskSection title="Rubric" items={task.spec.rubric} flat={flat} />
        </>
      )}
      {task.kind === "quick" && (
        <TaskSection title="Checklist" items={task.spec.checklist} flat={flat} />
      )}

      {task.kind !== "exam" && task.resources.length > 0 && (
        <div className="mt-4">
          <h3 className="text-[15px] font-semibold text-heading">Resources</h3>
          <ul className="mt-1 space-y-1">
            {task.resources.map((resource) => (
              <li key={resource.url}>
                <a
                  className="text-[15px] font-semibold text-leaf-ink underline underline-offset-2"
                  href={resource.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {resource.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function TaskSection({
  title,
  items,
  ordered = false,
  flat = false,
}: {
  title: string;
  items: string[];
  ordered?: boolean;
  flat?: boolean;
}) {
  const List = ordered ? "ol" : "ul";
  return (
    <div className={flat ? "mt-3" : "mt-4"}>
      <h3 className="text-[15px] font-semibold text-heading">{title}</h3>
      <List
        className={`mt-1 space-y-1 pl-5 text-[15px] text-muted ${
          ordered ? "list-decimal" : "list-disc"
        }`}
      >
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </List>
    </div>
  );
}
