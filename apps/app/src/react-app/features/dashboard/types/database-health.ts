export type DatabaseHealth =
  | { status: 'ok'; database: 'connected' }
  | { status: 'error'; database: 'not_configured' | 'invalid_url_scheme' | 'unavailable'; expected?: string };
