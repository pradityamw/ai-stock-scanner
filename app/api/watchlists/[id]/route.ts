import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

type RouteParams = { params: { id: string } };

/**
 * DELETE /api/watchlists/[id]
 * Delete a watchlist and its items
 */
export async function DELETE(_req: Request, { params }: RouteParams) {
  try {
    const id = parseInt(params.id);
    if (isNaN(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    // Delete items first (FK constraint)
    await supabase.from("watchlist_items").delete().eq("watchlist_id", id);
    const { error } = await supabase.from("watchlists").delete().eq("id", id);
    if (error) throw error;

    return NextResponse.json({ message: "Deleted" });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
