import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { toggleWishlist, wishlistQuery } from "@/lib/student.functions";

/** Save/unsave a course to the signed-in student's wishlist. */
export function WishlistButton({ courseId }: { courseId: string }) {
  const { session, ready } = useSession();
  const qc = useQueryClient();
  const toggle = useServerFn(toggleWishlist);
  const { data } = useQuery({ ...wishlistQuery(), enabled: !!session });
  const saved = !!data?.some((w) => w.course_id === courseId);
  const m = useMutation({
    mutationFn: () => toggle({ data: { courseId, saved: !saved } }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ["me", "wishlist"] }); toast.success(r.saved ? "Saved to your wishlist" : "Removed from your wishlist"); },
    onError: () => toast.error("Could not update your wishlist."),
  });
  if (!ready) return null;
  if (!session) return <Button asChild variant="outline" className="w-full"><Link to="/login"><Heart />Sign in to save</Link></Button>;
  return <Button variant="outline" className="w-full" aria-pressed={saved} disabled={m.isPending} onClick={() => m.mutate()}><Heart className={saved ? "fill-primary text-primary" : ""} />{saved ? "Saved to wishlist" : "Add to wishlist"}</Button>;
}
