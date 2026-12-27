import { useEffect } from 'react'

/** Name the browser tab after the page, e.g. "AAPL | Clearsift". */
export function usePageTitle(title: string | null): void {
  useEffect(() => {
    document.title = title ? `${title} | Clearsift` : 'Clearsift'
  }, [title])
}
