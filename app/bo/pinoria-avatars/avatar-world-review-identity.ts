/** PAP-2153 / PNR-WORLD: pure identity constants shared by server admission and presentation. */
export const avatarWorldReviewMarker="AVATAR-WORLD-MOCK-001";
export const WORLD_PERMISSIONS=["pinoria.avatar.directory.view","pinoria.self.loadout.view","pinoria.world.avatar.view","pinoria.world.avatar.grant","pinoria.world.avatar.configure","pinoria.world.avatar.set_live"] as const;
export const WORLD_REVIEW_PERMISSIONS=WORLD_PERMISSIONS.slice(0,3);
