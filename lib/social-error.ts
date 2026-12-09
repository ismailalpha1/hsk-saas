import { errorText } from "./error-message.ts";

const FRIEND_NOT_AVAILABLE = "Username was not found or is not discoverable";

export function friendRequestErrorText(error: unknown, notAvailableMessage: string): string {
  const message = errorText(error);
  return message.toLowerCase().includes(FRIEND_NOT_AVAILABLE.toLowerCase())
    ? notAvailableMessage
    : message;
}
