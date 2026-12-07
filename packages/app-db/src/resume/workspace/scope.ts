/* What every workspace helper needs: the database, the résumé, and its owner. */
import {
  addEntity,
  layoutIds,
  setExperienceBullets,
  type LayoutEntityKey,
  type ResumeLayout,
} from "@repo/isomorphic/resume/layout";
import type { AppDb } from "../../collections/types";
import { libraryBulletIds } from "../../rows/library-resolve";
import { editLayout } from "../../rows/resume-layout-rows";

export type WorkspaceScope = {
  db: AppDb;
  resumeId: string;
  userId: string;
};

export function layoutOps({ db, resumeId }: WorkspaceScope) {
  function edit(change: (layout: ResumeLayout) => ResumeLayout) {
    editLayout(db, resumeId, change);
  }

  /** Adds a library row to one list; a newly added experience starts with all its library bullets. */
  function addToLayout(key: LayoutEntityKey, id: string) {
    edit((layout) => {
      if (layoutIds(layout, key).includes(id)) return layout;
      return key === "experiences"
        ? setExperienceBullets(layout, id, libraryBulletIds(db, id))
        : addEntity(layout, key, id);
    });
  }

  return { edit, addToLayout };
}

export type LayoutOps = ReturnType<typeof layoutOps>;
