import { constants, copyFileSync, mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { CURRENT_USER_ID } from "./current-user.ts"
import { loadCollages, saveCollages } from "./collage-store.ts"
import { createAlbumServer } from "./http.ts"
import { loadPhotos, savePhotos } from "./photo-store.ts"
import { loadAlbums, saveAlbums } from "./store.ts"
import { defaultExistingUsersToAdmin, loadUsers, saveUsers } from "./user-store.ts"


const seedDir = fileURLToPath(new URL("../data/", import.meta.url))
const dataDir = process.env.SMARTALBUM_DATA_DIR || seedDir
const dataFile = join(dataDir, "albums.json")
const photosFile = join(dataDir, "photos.json")
const collagesFile = join(dataDir, "collages.json")
const uploadsDir = join(dataDir, "uploads")
const usersFile = join(dataDir, "users.json")
mkdirSync(uploadsDir, { recursive: true })
if (dataDir !== seedDir) {
  for (const name of ["albums.json", "users.json"]) {
    try { copyFileSync(join(seedDir, name), join(dataDir, name), constants.COPYFILE_EXCL) }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err }
  }
}

const photos = loadPhotos(photosFile)
const users = loadUsers(usersFile)
if (defaultExistingUsersToAdmin(users)) saveUsers(usersFile, users)
const collages = loadCollages(collagesFile)
const server = createAlbumServer({
  albums: loadAlbums(dataFile),
  saveAlbums: (all) => saveAlbums(dataFile, all),
  ownerId: CURRENT_USER_ID,
  users,
  saveUsers: (all) => saveUsers(usersFile, all),
  photoStorage: { photos, uploadsDir, save: (all) => savePhotos(photosFile, all) },
  collageStorage: { collages, save: (all) => saveCollages(collagesFile, all) },
})

server.listen(3000, () => {
  console.log("Album API on http://localhost:3000")
})
