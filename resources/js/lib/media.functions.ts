import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MAX_IMAGE_BYTES, validateRaster } from "./media-rules";

export const uploadImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => {
    if (!(data instanceof FormData)) throw new Error("Invalid upload");
    return data;
  })
  .handler(async ({data, context}) => {
    const permissions = await Promise.all(["cms.edit", "courses.update"].map(async permission => {
      const {data: allowed, error} = await context.supabase.rpc("has_permission", {
        _user_id: context.userId, _permission: permission,
      });
      return !error && allowed === true;
    }));
    if (!permissions.some(Boolean)) throw new Error("No upload permission");
    const file = data.get("file");
    if (!(file instanceof Blob) || !file.size || file.size > MAX_IMAGE_BYTES) throw new Error("Invalid image size");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mime = validateRaster(bytes, file.type);
    // Privilege is used only after active-user permission and byte validation.
    const {supabaseAdmin} = await import("@/integrations/supabase/client.server");
    const {storeOrReuseImage} = await import('./media-storage.server');
    return storeOrReuseImage(supabaseAdmin.storage.from('media'), bytes, mime);
  });
