export function Save({ busy }) {
  return (
    <section className="card">
      <button className={busy ? "btn" : "btn btn-primary"}>Save changes</button>
    </section>
  );
}
