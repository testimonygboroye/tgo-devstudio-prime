export type AdminPushCategory = string;

export interface AdminPushNotification {
  title: string;
  body: string;
  url: string;
  category: AdminPushCategory;
  tag?: string;
  conversationId?: string;
  aiScope?: "public" | "client" | "admin";
  forceNativeSound?: boolean;
}
