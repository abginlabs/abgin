interface Props {
  readonly tone: "primary" | "error";
}

export function Save({ tone }: Props) {
  return (
    <section className="card">
      <button className={`btn ${tone === "primary" ? "btn-primary" : "btn-error"}`}>Save changes</button>
    </section>
  );
}
