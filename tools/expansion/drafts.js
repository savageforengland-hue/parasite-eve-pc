// Keep project data separate from the small list used in the recovery dialog.
let database;
function openDB() {
  return (database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("expansion-studio", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("projects");
      request.result.createObjectStore("index");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}
async function transaction(mode, operation) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["projects", "index"], mode);
    tx.onabort = () => reject(tx.error);
    const request = operation(
      tx.objectStore("projects"),
      tx.objectStore("index"),
    );
    tx.oncomplete = () => resolve(request?.result);
  });
}
export function writeDraft(project) {
  return transaction("readwrite", (projects, index) => {
    projects.put(project, project.draftId);
    index.put(
      {
        key: project.draftId,
        title: project.title,
        time: Date.now(),
        rooms: project.rooms.length,
      },
      project.draftId,
    );
  });
}
export const drafts = () =>
  transaction("readonly", (_, index) => index.getAll());
export const readDraft = (key) =>
  transaction("readonly", (projects) => projects.get(key));
export const removeDraft = (key) =>
  transaction("readwrite", (projects, index) => {
    projects.delete(key);
    index.delete(key);
  });
