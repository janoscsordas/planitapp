import { useState } from "react";
import { LaptopIcon, SmartphoneIcon } from "lucide-react";
import type { TaskStatus } from "@planit/shared";
import { cn } from "@/lib/utils";
import { StatusMenu } from "@/components/tasks/status-menu";
import { sampleTask } from "./sample-data";

const screens = [
  { id: "anna", label: "Anna laptopja", icon: LaptopIcon },
  { id: "bence", label: "Bence telefonja", icon: SmartphoneIcon },
];

/** Two people's view of the same tasks: changing a status on one shows up on the other. */
export function SyncedScreens() {
  const [tasks, setTasks] = useState(() => [
    sampleTask({ id: "a", title: "Ajánlat küldése", status: "in_progress" }),
    sampleTask({ id: "b", title: "Terem lefoglalása", status: "todo" }),
    sampleTask({ id: "c", title: "Plakát nyomtatása", status: "review" }),
  ]);
  const [last, setLast] = useState<{ screen: string; task: string } | null>(null);

  function change(screen: string, task: string, status: TaskStatus) {
    setTasks((all) => all.map((t) => (t.id === task ? { ...t, status } : t)));
    setLast({ screen, task });
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {screens.map(({ id, label, icon: Icon }) => (
        <section key={id} aria-label={label} className="min-w-0 rounded-xl border bg-card">
          <h3 className="flex items-center gap-2 border-b px-4 py-3 text-sm text-muted-foreground">
            <Icon className="size-4" aria-hidden /> {label}
          </h3>
          <ul className="divide-y">
            {tasks.map((task) => (
              <li
                key={task.id}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 transition-colors duration-500",
                  // Marks what just arrived from the other screen.
                  last?.task === task.id && last.screen !== id && "bg-brand/10",
                )}
              >
                <span className="text-sm font-medium">{task.title}</span>
                <StatusMenu task={task} onChange={(status) => change(id, task.id, status)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
