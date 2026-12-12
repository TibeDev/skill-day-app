import type { DailyTask } from "../../domain/schemas";

const DIFFICULTY_COLOR: Record<DailyTask["difficulty"], string> = {
  easy: "text-leaf-ink",
  medium: "text-sunny-ink",
  hard: "text-coral-ink",
};

export function TaskDetails({
  task,
  flat = false,
  showTitle = true,
}: {
  task: DailyTask;
  flat?: boolean;
  showTitle?: boolean;
}) {
  return (
    <section className={flat ? "task-details" : "card"}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className={`chip ${DIFFICULTY_COLOR[task.difficulty]}`}>
            {task.difficulty} · {task.kind}
          </span>
          {showTitle && (
            <h2 className="mt-1 font-display text-[20px] leading-tight font-bold text-heading">
              {task.title}
            </h2>
          )}
        </div>
        <span className="chip shrink-0 text-muted">{task.estMinutes} min</span>
      </div>

      <TaskSection title="Objectives" items={task.objectives} flat={flat} />
      <TaskSection title="Steps" items={task.steps} ordered flat={flat} />

      {task.kind === "project" && "brief" in task.spec && (
        <TaskSection title="Project brief" items={[task.spec.brief]} flat={flat} />
      )}
      {task.kind === "project" && "deliverables" in task.spec && (
        <TaskSection title="Deliverables" items={task.spec.deliverables} flat={flat} />
      )}
      {task.kind === "project" && "requirements" in task.spec && (
        <TaskSection title="Requirements" items={task.spec.requirements} flat={flat} />
      )}
      {task.kind === "project" && "rubric" in task.spec && (
        <TaskSection title="Rubric" items={task.spec.rubric} flat={flat} />
      )}
      {task.kind === "quick" && "checklist" in task.spec && (
        <TaskSection title="Checklist" items={task.spec.checklist} flat={flat} />
      )}
      {task.kind === "exam" && "topic" in task.spec && (
        <div className="mt-4">
          <h3 className="text-[15px] font-semibold text-heading">Exam</h3>
          <p className="mt-1 text-[15px] text-muted">
            {task.spec.topic} · pass at {task.spec.passScore}/100 · {task.spec.questions.length} questions
          </p>
        </div>
      )}

      {task.resources.length > 0 && (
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
