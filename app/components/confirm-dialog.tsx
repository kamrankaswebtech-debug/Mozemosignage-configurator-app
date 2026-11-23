import { useEffect, useRef, useState } from "react";

/**
 * App-wide confirmation popup for destructive buttons.
 *
 * Usage: put `data-confirm="Delete \"X\"?"` on any submit button inside a form
 * (e.g. `<s-button type="submit" data-confirm={...}>Delete</s-button>`).
 *
 * Why: the old pattern `onClick={(e) => { if (!confirm(...)) e.preventDefault(); }}` did not work
 * on Polaris `<s-button>` — the web component submits its form from its own click handler before
 * React's (delegated) onClick runs, so the item was deleted even after pressing Cancel.
 *
 * This guard listens to clicks in the CAPTURE phase on the document, i.e. before the button
 * itself sees the click, blocks it, and shows a modal. "Cancel" does nothing; "Done" submits the
 * button's form (requestSubmit, so React Router fetcher forms handle it exactly as before).
 */
export function ConfirmDialogHost() {
    const [message, setMessage] = useState<string | null>(null);
    const targetRef = useRef<HTMLElement | null>(null);
    const bypassRef = useRef<HTMLElement | null>(null);
    const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        const onClick = (e: MouseEvent) => {
            const start = e.target as Element | null;
            const el = start && typeof start.closest === "function"
                ? (start.closest("[data-confirm]") as HTMLElement | null)
                : null;
            if (!el) return;
            // A programmatic re-click after "Done" (fallback path) goes through untouched.
            if (bypassRef.current === el) {
                bypassRef.current = null;
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            targetRef.current = el;
            setMessage(el.getAttribute("data-confirm") || "Are you sure?");
        };
        document.addEventListener("click", onClick, true);
        return () => document.removeEventListener("click", onClick, true);
    }, []);

    useEffect(() => {
        if (message === null) return;
        // Focus Cancel (the safe choice) so an accidental Enter never deletes.
        cancelBtnRef.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                close();
            }
        };
        document.addEventListener("keydown", onKey, true);
        return () => document.removeEventListener("keydown", onKey, true);
    }, [message]);

    const close = () => {
        setMessage(null);
        targetRef.current = null;
    };

    const confirmAction = () => {
        const el = targetRef.current;
        close();
        if (!el || !el.isConnected) return;
        const form = el.closest("form");
        if (form) {
            if (typeof form.requestSubmit === "function") form.requestSubmit();
            else form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
            return;
        }
        // Not inside a form: replay the click and let it through this time.
        bypassRef.current = el;
        el.click();
    };

    if (message === null) return null;

    return (
        <div
            role="presentation"
            onClick={(e) => { if (e.target === e.currentTarget) close(); }}
            style={{
                position: "fixed", inset: 0, zIndex: 100000,
                background: "rgba(0, 0, 0, 0.45)",
                display: "flex", alignItems: "center", justifyContent: "center",
                padding: 16,
            }}
        >
            <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="moz-confirm-title"
                aria-describedby="moz-confirm-msg"
                style={{
                    width: "100%", maxWidth: 420, background: "#fff", borderRadius: 12,
                    boxShadow: "0 20px 50px rgba(0, 0, 0, 0.3)", overflow: "hidden",
                    fontFamily: "inherit", color: "#303030",
                }}
            >
                <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "16px 20px", borderBottom: "1px solid #ebebeb" }}>
                    <span
                        aria-hidden="true"
                        style={{
                            width: 28, height: 28, borderRadius: "50%", background: "#fee8e7", color: "#c70a24",
                            display: "inline-flex", alignItems: "center", justifyContent: "center",
                            fontWeight: 700, fontSize: 16, flex: "0 0 auto",
                        }}
                    >!</span>
                    <h2 id="moz-confirm-title" style={{ margin: 0, fontSize: 16, fontWeight: 650 }}>Alert: Confirm delete</h2>
                </div>
                <div style={{ padding: "16px 20px" }}>
                    <p id="moz-confirm-msg" style={{ margin: 0, fontSize: 14, lineHeight: 1.5, wordBreak: "break-word" }}>{message}</p>
                    <p style={{ margin: "8px 0 0", fontSize: 13, color: "#616161" }}>This action cannot be undone. Press Done to continue or Cancel to keep it.</p>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "12px 20px 16px", borderTop: "1px solid #ebebeb" }}>
                    <button
                        ref={cancelBtnRef}
                        type="button"
                        onClick={close}
                        style={{
                            padding: "7px 16px", borderRadius: 8, border: "1px solid #c9c9c9", background: "#fff",
                            color: "#303030", fontSize: 13, fontWeight: 600, cursor: "pointer",
                        }}
                    >Cancel</button>
                    <button
                        type="button"
                        onClick={confirmAction}
                        style={{
                            padding: "7px 16px", borderRadius: 8, border: "1px solid #c70a24", background: "#c70a24",
                            color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer",
                        }}
                    >Done</button>
                </div>
            </div>
        </div>
    );
}
