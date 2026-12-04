export function ErrorBanner({
  title = "Gagal memuat data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="error-banner" role="alert">
      <div className="error-banner-icon">!</div>
      <div className="error-banner-body">
        <b>{title}</b>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button type="button" className="secondary-btn" onClick={onRetry}>
          Coba Lagi
        </button>
      )}
    </div>
  );
}
