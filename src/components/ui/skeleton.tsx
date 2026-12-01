export function Skeleton() {
  return (
    <div className="skeleton-page">
      <div className="skeleton title-skeleton" />
      <div className="stats-grid">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="card skeleton card-skeleton" />
        ))}
      </div>
      <div className="card skeleton table-skeleton" />
    </div>
  );
}
