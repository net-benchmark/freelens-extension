import { Renderer } from "@freelensapp/extensions";
import { useState } from "react";
import { saveReport } from "../check-ipc";
import styles from "./report-actions.module.scss";
import severities from "./severity.module.scss";

import type { CheckReport } from "../../common/benchmark";

const {
  Component: { Button, CopyToClipboardIcon },
} = Renderer;

/** The commands behind a result, to run it again in a terminal, and its files. */
export const ReportActions = ({ report }: { report: CheckReport }) => {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed: boolean }>();

  const save = async () => {
    setSaving(true);
    setMessage(undefined);
    const result = await saveReport(report.id);

    setSaving(false);
    if (!result.ok) {
      setMessage({ text: result.error, failed: true });
    } else if (result.value) {
      setMessage({ text: `Saved in ${result.value}`, failed: false });
    }
  };

  return (
    <div className={styles.actions} data-testid="net-benchmark-actions">
      <div className={styles.title}>Run this in a terminal</div>
      {report.commands.map((command) => (
        <Command key={command} command={command} />
      ))}
      <Button light label="Save report (CSV, Excel, JSON)" disabled={saving} onClick={save} />
      {message && <p className={message.failed ? severities.error : undefined}>{message.text}</p>}
    </div>
  );
};

export const Command = ({ command }: { command: string }) => (
  <div className={styles.command}>
    <code title={command}>{command}</code>
    <CopyToClipboardIcon getText={() => command} />
  </div>
);
