"use client";
import { useState, useTransition } from "react";
import { useCopy } from "@/components/CopyProvider";
import { ConfirmDialog } from "@/components/Dialog";
import { DeleteIcon } from "@/components/icons";
import { Notice } from "@/components/Notice";
import { ui } from "@/components/ui";
import { removeVersion, type Result } from "../../actions";

// Deletes one version, after a question that says what goes with it; once deleted its card is gone, so only a refusal is shown.
export function DeleteVersion({ versionId, number, feedback, last }: { versionId: string; number: number; feedback: number; last: boolean }) {
  const t = useCopy();
  const m = t.admin.model;
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, start] = useTransition();
  return (
    <>
      <button type="button" aria-label={m.removeVersion(number)} onClick={() => setAsking(true)} className={`${ui.danger} min-h-9 px-3 text-sm`}>
        <DeleteIcon aria-hidden="true" className={ui.iconSize} />
        {m.removeShort}
      </button>
      <ConfirmDialog
        open={asking}
        title={m.removeTitle(number)}
        text={
          <>
            <p>{m.removeConfirm(feedback)}</p>
            {last && <p>{m.removeLast}</p>}
            <Notice result={result} />
          </>
        }
        confirm={m.removeShort}
        cancel={t.common.cancel}
        busy={busy}
        onClose={() => {
          setAsking(false);
          setResult(null);
        }}
        onConfirm={() =>
          start(async () => {
            const r = await removeVersion(versionId);
            if (!r.ok) setResult(r);
          })
        }
      />
    </>
  );
}
