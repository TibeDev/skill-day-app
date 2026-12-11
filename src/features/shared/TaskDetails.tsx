import type { DailyTask } from "../../domain/schemas";

const DIFFICULTY_STYLE: Record<DailyTask["difficulty"], string> = {
  easy: "bg-emerald-100 text-emerald-800",
  medium: "bg-amber-100 text-amber-800",
  hard: "bg-rose-100 text-rose-800",
};

export function TaskDetails({ task }: { task: DailyTask }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className={`rounded-full px-2 py-1 text-xs font-semibold ${DIFFICULTY_STYLE[task.difficulty]}`}>
            {task.difficulty} · {task.kind}
          </span>
          <h2 className="mt-2 text-xl font-semibold">{task.title}</h2>
        </div>
        <span className="shrink-0 text-sm text-slate-500">{task.estMinutes} min</span>
      </div>

      <TaskSection title="Objectives" items={task.objectives} />
      <TaskSection title="Steps" items={task.steps} ordered />

      {task.kind === "project" && "brief" in task.spec && (
        <TaskSection title="Project brief" items={[task.spec.brief]} />
      )}
      {task.kind === "project" && "deliverables" in task.spec && (
        <TaskSection title="Deliverables" items={task.spec.deliverables} />
      )}
      {task.kind === "project" && "requirements" in task.spec && (
        <TaskSection title="Requirements" items={task.spec.requirements} />
      )}
      {task.kind === "project" && "rubric" in task.spec && (
        <TaskSection title="Rubric" items={task.spec.rubric} />
      )}
      {task.kind === "quick" && "checklist" in task.spec && (
        <TaskSection title="Checklist" items={task.spec.checklist} />
      )}
      {task.kind === "exam" && "topic" in task.spec && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-slate-800">Exam</h3>
          <p className="mt-1 text-sm text-slate-600">
            {task.spec.topic} · pass at {task.spec.passScore}/100 · {task.spec.questions.length} questions
          </p>
        </div>
      )}

      {task.resources.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold text-slate-800">Resources</h3>
          <ul className="mt-1 space-y-1">
            {task.resources.map((resource) => (
              <li key={resource.url}>
                <a
                  className="text-sm text-indigo-600 underline underline-offset-2"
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

function TaskSection({ title, items, ordered = false }: { title: string; items: string[]; ordered?: boolean }) {
  const List = ordered ? "ol" : "ul";
  return (
    <div className="mt-4">
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      <List className={`mt-1 space-y-1 pl-5 text-sm text-slate-600 ${ordered ? "list-decimal" : "list-disc"}`}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </List>
    </div>
  );
}
