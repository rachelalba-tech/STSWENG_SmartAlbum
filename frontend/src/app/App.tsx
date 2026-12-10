import { useEffect, useState } from "react"
import { addPhotosToAlbum, createAlbum, deleteAlbum, fetchAlbum, fetchAlbums, fetchPhotos, fetchSession, logout, removePhotoFromAlbum, reorderAlbumPhotos, saveAlbumGrade, saveCroppedPhoto, saveGradedPhoto, savePhotoDetails, saveRotatedPhoto, updateAlbum } from "./api.ts"
import type { Album, Photo, User } from "./api.ts"
import { LoginPage } from "./LoginPage.tsx"
import { SignUpPage } from "./SignUpPage.tsx"
import { AlbumPage } from "./AlbumPage.tsx"
import { AlbumPreview } from "./AlbumPreview.tsx"
import { AppTabs } from "./AppTabs.tsx"
import { PhotoUpload } from "./PhotoUpload.tsx"
import { PhotoGallery } from "./PhotoGallery.tsx"
import { DuplicatePhotos } from "./DuplicatePhotos.tsx"
import { LowQualityPhotos } from "./LowQualityPhotos.tsx"
import { SimilarPhotos } from "./SimilarPhotos.tsx"
import { albumIdFromHash, isSignUpHash, pageFromHash, previewAlbumIdFromHash } from "./route.ts"
import { AlbumManager } from "./AlbumManager.tsx"
import type { ManagedAlbum } from "./AlbumManager.tsx"
import { useCollages } from "./useCollages.ts"
import { deletePhoto } from "./photoApi.ts"

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const onHash = () => setHash(window.location.hash)
    window.addEventListener("hashchange", onHash)
    return () => window.removeEventListener("hashchange", onHash)
  }, [])
  return hash
}

const toManaged = (a: Album, viewerId: string): ManagedAlbum => ({
  id: a.id,
  name: a.title,
  description: a.description ?? "",
  collaborationEnabled: false,
  collaborators: [],
  sharedWithMe: a.ownerId !== viewerId,
})

function replaceRotatedPhoto(photos: Photo[], previousSrc: string, saved: Photo): Photo[] {
  return photos.map((p) =>
    p.id === saved.id || p.src === previousSrc
      ? { ...p, src: saved.src, thumbnail: saved.thumbnail }
      : p,
  )
}

function replacePhotoDetails(photos: Photo[], previousSrc: string, saved: Photo): Photo[] {
  return photos.map((p) => p.id === saved.id || p.src === previousSrc || p.src === saved.src
    ? { ...p, title: saved.title, description: saved.description }
    : p)
}

function AlbumListRoute({ canLabel, viewerId }: { canLabel: boolean; viewerId: string }) {
  const [albums, setAlbums] = useState<ManagedAlbum[] | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [error, setError] = useState<string | null>(null)
  const { collages, status, reload, save, remove } = useCollages()

  useEffect(() => {
    let active = true
    fetchAlbums().then(
      (next) => {
        if (active) setAlbums(next.map((album) => toManaged(album, viewerId)))
        // Collages/counts need every album membership, not the deduplicated library.
        Promise.all(next.map((album) => fetchPhotos(album.id))).then(
          (members) => { if (active) setPhotos(members.flat()) },
          () => {},
        )
      },
      () => {
        if (active) setError("Could not load albums. Start the server with npm start in server/.")
      },
    )
    return () => {
      active = false
    }
  }, [viewerId])

  if (error) return <p>{error}</p>
  if (!albums) return <p>Loading albums…</p>
  return (
    <>
      {status === "error" && (
        <p role="alert">
          Couldn't load saved collages. <button onClick={reload}>Retry</button>
        </p>
      )}
      <AlbumManager
        canLabel={canLabel}
        albums={albums}
        photos={photos}
        collages={collages}
        onCollageSave={save}
        onCollageDelete={remove}
        onAlbumCreate={async (a) => {
          const saved = await createAlbum(a.name, a.description)
          setAlbums((prev) => [...(prev ?? []), toManaged(saved, viewerId)])
        }}
        onAlbumUpdate={async (a) => {
          const current = albums.find((x) => x.id === a.id)
          if (current?.name !== a.name || current?.description !== a.description) {
            const saved = await updateAlbum(a.id, a.name, a.description)
            a = { ...a, name: saved.title, description: saved.description ?? "" }
          }
          setAlbums((prev) => (prev ?? []).map((x) => x.id === a.id ? a : x))
        }}
        onAlbumDelete={async (id) => {
          await deleteAlbum(id)
          setAlbums((prev) => (prev ?? []).filter((a) => a.id !== id))
          setPhotos((prev) => prev.filter((p) => p.albumId !== id))
          reload()
        }}
        onAlbumSelect={(id) => {
          window.location.hash = id ? `#/albums/${encodeURIComponent(id)}` : "#/"
        }}
      />
    </>
  )
}

function AlbumRoute({ id, preview = false, canLabel, viewerId }: { id: string; preview?: boolean; canLabel: boolean; viewerId: string }) {
  const [album, setAlbum] = useState<Album | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [photoStatus, setPhotoStatus] = useState<"loading" | "ready" | "error">("loading")
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [library, setLibrary] = useState<Photo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [photoAttempt, setPhotoAttempt] = useState(0)

  useEffect(() => {
    let active = true
    fetchAlbum(id).then(
      (next) => {
        if (active) setAlbum(next)
      },
      (err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not open album")
      },
    )
    return () => {
      active = false
    }
  }, [id])

  async function reloadPhotos() {
    const [next, nextLibrary] = await Promise.all([fetchPhotos(id), fetchPhotos()])
    setPhotos(next)
    setLibrary(nextLibrary)
    setPhotoStatus("ready")
    setPhotoError(null)
  }

  useEffect(() => {
    let active = true
    fetchPhotos(id).then(
      (next) => {
        if (active) {
          setPhotos(next)
          setPhotoStatus("ready")
        }
      },
      () => {
        if (active) {
          setPhotoStatus("error")
          setPhotoError("Could not load photos.")
        }
      },
    )
    return () => {
      active = false
    }
  }, [id, photoAttempt])

  const retryPhotos = () => {
    setPhotoStatus("loading")
    setPhotoError(null)
    setPhotoAttempt((attempt) => attempt + 1)
  }

  useEffect(() => {
    let active = true
    fetchPhotos().then((next) => { if (active) setLibrary(next) }, () => {
      if (active) setPhotoError("Could not load the photo library.")
    })
    return () => { active = false }
  }, [])

  async function removePhoto(photoId: string) {
    try {
      await removePhotoFromAlbum(id, photoId)
      setPhotos((prev) => prev.filter((p) => p.id !== photoId))
      setPhotoError(null)
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Could not remove photo")
    }
  }

  if (error) {
    return (
      <>
        <a className="back" href="#/">
          All albums
        </a>
        <p>{error}</p>
      </>
    )
  }
  if (!album) return <p>Loading album…</p>
  const owner = album.ownerId === viewerId
  return (
    <>
      {preview ? (
        <AlbumPreviewRoute album={album} photos={photos} photoStatus={photoStatus} onRetryPhotos={retryPhotos} />
      ) : (
        <>
          <AlbumPage
            album={album} photos={photos} library={library} onRemove={removePhoto} onPhotosChanged={reloadPhotos}
            owner={owner}
            onUpdate={canLabel && owner ? async (title, description) => setAlbum(await updateAlbum(id, title, description)) : undefined}
            onSaveAlbumGrade={owner ? async (grading) => setAlbum(await saveAlbumGrade(id, grading)) : undefined}
            onReorder={owner ? async (ids) => setPhotos(await reorderAlbumPhotos(id, ids)) : undefined}
            onAdd={async (ids) => setPhotos(await addPhotosToAlbum(id, ids))}
            onRotate={async (photo, degrees) => {
              const saved = await saveRotatedPhoto(photo, degrees)
              setPhotos((prev) => replaceRotatedPhoto(prev, photo.src, saved))
              setLibrary((prev) => (prev ? replaceRotatedPhoto(prev, photo.src, saved) : prev))
            }}
            onGrade={async (photo, grading) => {
              const saved = await saveGradedPhoto(photo, grading)
              setPhotos((prev) => replaceRotatedPhoto(prev, photo.src, saved))
              setLibrary((prev) => (prev ? replaceRotatedPhoto(prev, photo.src, saved) : prev))
            }}
            onCrop={async (photo, crop) => {
              const saved = await saveCroppedPhoto(photo, crop)
              setPhotos((prev) => replaceRotatedPhoto(prev, photo.src, saved))
              setLibrary((prev) => prev ? replaceRotatedPhoto(prev, photo.src, saved) : prev)
            }}
            onSaveDetails={async (photo, title, description) => {
              const saved = await savePhotoDetails(photo.id, title, description)
              setPhotos((prev) => replacePhotoDetails(prev, photo.src, saved))
              setLibrary((prev) => prev ? replacePhotoDetails(prev, photo.src, saved) : prev)
            }}
          />
          {photoError && <p>{photoError}</p>}
        </>
      )}
    </>
  )
}

function AlbumPreviewRoute({
  album, photos, photoStatus, onRetryPhotos,
}: {
  album: Album
  photos: Photo[]
  photoStatus: "loading" | "ready" | "error"
  onRetryPhotos: () => void
}) {
  const { collages, status, reload } = useCollages()
  return (
    <AlbumPreview
      album={album}
      photos={photos}
      collages={collages}
      collagesStatus={status}
      photoStatus={photoStatus}
      onRetryCollages={reload}
      onRetryPhotos={onRetryPhotos}
    />
  )
}

function UploadRoute() {
  const [albums, setAlbums] = useState<Album[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lastAlbumId, setLastAlbumId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetchAlbums().then(
      (next) => {
        if (active) setAlbums(next)
      },
      () => {
        if (active) setError("Could not load albums. Start the server with npm start in server/.")
      },
    )
    return () => {
      active = false
    }
  }, [])

  if (error) return <p>{error}</p>
  if (!albums) return <p>Loading albums…</p>
  return (
    <div className="page">
      <PhotoUpload
        albums={albums.map((a) => ({ id: a.id, name: a.title }))}
        onUploaded={(added) => setLastAlbumId(added[0].albumId)}
      />
      {lastAlbumId !== null && (
        <p>
          {lastAlbumId ? (
            <a href={`#/albums/${encodeURIComponent(lastAlbumId)}`}>View the album</a>
          ) : (
            <a href="#/photos">View in Photos</a>
          )}
        </p>
      )}
    </div>
  )
}

function PhotosRoute() {
  const [photos, setPhotos] = useState<Photo[] | null>(null)
  const [albums, setAlbums] = useState<Album[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([fetchPhotos(), fetchAlbums()]).then(
      ([nextPhotos, nextAlbums]) => {
        if (active) {
          setPhotos(nextPhotos)
          setAlbums(nextAlbums)
        }
      },
      () => {
        if (active) setError("Could not load photos or albums. Start the server with npm start in server/.")
      },
    )
    return () => {
      active = false
    }
  }, [loadAttempt])

  async function reloadPhotos() {
    const next = await fetchPhotos()
    setPhotos(next)
    setError(null)
  }

  if (error) return <p role="alert">{error} <button type="button" onClick={() => {
    setError(null)
    setLoadAttempt((attempt) => attempt + 1)
  }}>Retry</button></p>
  if (!photos || !albums) return <p>Loading photos and albums…</p>
  return (
    <>
      <div className="photo-tools">
        <DuplicatePhotos onPhotosChanged={reloadPhotos} />
        <SimilarPhotos photos={photos} onPhotosChanged={reloadPhotos} />
        <LowQualityPhotos photos={photos} onPhotosChanged={reloadPhotos} />
      </div>
      <PhotoGallery photos={photos} albums={albums} onSaveRotation={async (photo, degrees) => {
        const saved = await saveRotatedPhoto(photo, degrees)
        setPhotos((prev) => (prev ? replaceRotatedPhoto(prev, photo.src, saved) : prev))
      }} onSaveGrading={async (photo, grading) => {
        const saved = await saveGradedPhoto(photo, grading)
        setPhotos((prev) => (prev ? replaceRotatedPhoto(prev, photo.src, saved) : prev))
      }} onCrop={async (photo, crop) => {
        const saved = await saveCroppedPhoto(photo, crop)
        setPhotos((prev) => (prev ? replaceRotatedPhoto(prev, photo.src, saved) : prev))
      }} onSaveDetails={async (photo, title, description) => {
        const saved = await savePhotoDetails(photo.id, title, description)
        setPhotos((prev) => prev ? replacePhotoDetails(prev, photo.src, saved) : prev)
      }} onDelete={async (photoId) => {
        await deletePhoto(photoId)
        setPhotos((prev) => (prev ? prev.filter((p) => p.id !== photoId) : prev))
      }} />
    </>
  )
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null | undefined>(undefined)
  const [accountError, setAccountError] = useState<string | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [signedUpEmail, setSignedUpEmail] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    const expired = () => { if (active) setCurrentUser(null) }
    window.addEventListener("session-expired", expired)
    fetchSession().then((user) => { if (active) setCurrentUser(user) }, () => {
      if (active) setAccountError("Could not check your session. Check the API connection and retry.")
    })
    return () => { active = false; window.removeEventListener("session-expired", expired) }
  }, [attempt])
  const hash = useHash()
  const albumId = albumIdFromHash(hash)
  const previewId = previewAlbumIdFromHash(hash)
  const page = albumId || previewId ? "albums" : pageFromHash(hash)

  if (currentUser === undefined) return accountError ? <p role="alert">{accountError} <button onClick={() => {
    setAccountError(null); setAttempt((n) => n + 1)
  }}>Retry</button></p> : <p>Checking session…</p>
  if (!currentUser) {
    if (isSignUpHash(hash)) {
      // After sign up, send the person to the sign in page to log in with what they just chose.
      return <SignUpPage onSignedUp={(email) => { setSignedUpEmail(email); window.location.hash = "#/" }} />
    }
    return (
      <LoginPage
        notice={signedUpEmail ? `Account created. Sign in with ${signedUpEmail}.` : undefined}
        onLogin={(user) => { setAccountError(null); setSignedUpEmail(null); setCurrentUser(user) }}
      />
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <h1 className="brand"><img className="brand-logo" src="icon.svg" alt="" width="25" height="25" />
        Smart Photo Album</h1>
        <AppTabs active={page} />
        <div className="app-account">
          <span className="avatar" aria-hidden="true">{(currentUser.name ?? currentUser.username).slice(0, 1).toUpperCase()}</span>
          <span className="app-username">{currentUser.name ?? currentUser.username}</span>
          <button disabled={loggingOut} onClick={async () => {
            setLoggingOut(true); setAccountError(null)
            try { await logout(); setCurrentUser(null) } catch (err) {
              setAccountError(err instanceof Error ? err.message : "Could not log out")
            } finally { setLoggingOut(false) }
          }}>Log out</button>
        </div>
      </header>
      <main>
      {accountError && <p role="alert">{accountError}</p>}
      {previewId ? (
        // Keyed so switching between album and preview of the same id refetches and remounts.
        <AlbumRoute key={"preview:" + previewId} id={previewId} preview canLabel={currentUser.role === "admin"} viewerId={currentUser.id} />
      ) : albumId ? (
        <AlbumRoute key={albumId} id={albumId} canLabel={currentUser.role === "admin"} viewerId={currentUser.id} />
      ) : page === "upload" ? (
        <UploadRoute />
      ) : page === "photos" ? (
        <PhotosRoute />
      ) : (
        <AlbumListRoute canLabel={currentUser.role === "admin"} viewerId={currentUser.id} />
      )}
      </main>
    </div>
  )
}
