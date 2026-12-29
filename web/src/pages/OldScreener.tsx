import { Navigate, useLocation } from 'react-router'

/** The screener became the watchlist, so old links still land somewhere that works. */
export function OldScreener() {
  const { search } = useLocation()
  return <Navigate to={`/watchlist${search}`} replace />
}
