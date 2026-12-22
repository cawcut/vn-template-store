// VN's standard API response envelope: code 1 is success, anything
// else is an errs.ErrorCode with its message. Business errors keep HTTP 200,
// as VN does; only auth failures use 401.
export interface StandardApiResponse<T = undefined> {
  code: number;
  msg: string;
  data?: T;
}

export function success(): StandardApiResponse;
export function success<T>(data: T): StandardApiResponse<T>;
export function success<T>(data?: T): StandardApiResponse<T> {
  if (data === undefined) {
    return {
      code: 1,
      msg: 'success',
    };
  }
  return {
    code: 1,
    msg: 'success',
    data,
  };
}

export function failure(code: number, msg: string): StandardApiResponse {
  return {
    code,
    msg,
  };
}

// Error codes VN's API uses.
export const CODE = {
  AUTH_FAILED: -10,
  PARAMS_INVALID: -2,
  RESOURCE_NOT_FOUND: 404,
  MEDIA_HAS_UPLOADED: 600000,
  TEMPLATE_NOT_FOUND: 302000003,
} as const;

// errs.CODE_AUTH_FAILED, sent with HTTP 401.
export const AUTH_FAILED = failure(CODE.AUTH_FAILED, 'INVALID_SESSION');
