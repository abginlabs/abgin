// Abgin components in React are the same markup with `className`. One effect at the root starts the behaviors
// (useAbgin.ts); React renders, Abgin follows what is in the page. No wrapper components are needed.

import { useRef, useState } from "react";
import { useAbgin } from "./useAbgin.ts";

function Reports() {
  return (
    <div className="tabs" id="reports">
      <div className="tabs-list" role="tablist" aria-label="Reports">
        <button type="button" className="tab" role="tab" id="tab-week" aria-controls="panel-week" aria-selected="true">
          Week
        </button>
        <button
          type="button"
          className="tab"
          role="tab"
          id="tab-month"
          aria-controls="panel-month"
          aria-selected="false"
        >
          Month
        </button>
      </div>
      <div className="tabs-panel" role="tabpanel" id="panel-week">
        Twelve tasks were closed this week.
      </div>
      <div className="tabs-panel" role="tabpanel" id="panel-month" hidden>
        Forty tasks were closed this month.
      </div>
    </div>
  );
}

export function App() {
  useAbgin();
  const [reports, setReports] = useState(true);
  const [count, setCount] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <nav className="navbar" aria-label="Main">
        <a className="navbar-brand" href="#main">
          Tasks
        </a>
        <div className="navbar-end">
          <div className="dropdown">
            <button type="button" className="btn btn-ghost" popoverTarget="account" id="account-button">
              Account
            </button>
            <div className="dropdown-menu" popover="auto" id="account" data-placement="block-end end">
              <ul className="menu">
                <li>
                  <a className="menu-item" href="#main">
                    Profile
                  </a>
                </li>
                <li>
                  <a className="menu-item" href="#main">
                    Sign out
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </nav>
      <main id="main" className="page">
        <h1>Tasks</h1>
        <div className="row">
          <button type="button" className="btn btn-primary" id="add" onClick={() => setCount((n) => n + 1)}>
            Add a task ({count})
          </button>
          <button type="button" className="btn" id="toggle" onClick={() => setReports((shown) => !shown)}>
            {reports ? "Hide reports" : "Show reports"}
          </button>
          <button
            type="button"
            className="btn btn-error btn-outline"
            id="open"
            onClick={() => dialog.current?.showModal()}
          >
            Clear tasks
          </button>
        </div>
        {reports && <Reports />}
        <ul className="menu" id="tasks">
          {Array.from({ length: count }, (_, i) => (
            <li key={i}>
              <span className="menu-item">Task {i + 1}</span>
            </li>
          ))}
        </ul>
      </main>
      <dialog className="modal" id="clear" ref={dialog} aria-labelledby="clear-title">
        <form className="modal-box" method="dialog">
          <h2 className="modal-title" id="clear-title">
            Clear all tasks?
          </h2>
          <div className="modal-actions">
            <button type="submit" className="btn btn-ghost">
              Cancel
            </button>
            <button type="submit" className="btn btn-soft btn-error" onClick={() => setCount(0)}>
              Clear
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
