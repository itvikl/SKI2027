import {isPhoto} from '../../lib/avatar'

export default function Avatar({photo, name, size}: {photo?: string; name?: string; size?: 'lg' | 'md'}) {
  const ok = isPhoto(photo)
  return (
    <span className={'av2 ' + (size ?? '')} style={ok ? {backgroundImage: `url(${photo})`} : undefined} aria-hidden="true">
      {ok ? '' : (name || '?').trim().charAt(0)}
    </span>
  )
}
