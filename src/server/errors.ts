export class AppError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>) { super(message); }
}
export const notFound = (what = "Record") => new AppError(404, "not_found", `${what} was not found.`);
export const conflict = (code: string, message: string) => new AppError(409, code, message);
export const invalid = (message: string, fields?: Record<string, string>) => new AppError(422, "invalid", message, fields);
export const forbidden = () => new AppError(403, "forbidden", "Your role does not allow this.");
