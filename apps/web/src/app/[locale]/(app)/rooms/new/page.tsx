import { getLocale, getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { readProfile } from '@/features/profile/data';
import { inputClass, panel } from '@/features/profile/profile-card';
import { createRoom } from '@/features/rooms/actions';
import { RoomForm } from '@/features/rooms/room-form';
import { Link } from '@/i18n/navigation';

export default async function NewRoomPage() {
  const [profile, locale, t] = await Promise.all([readProfile('/me'), getLocale(), getTranslations('rooms')]);
  return (
    <section className="mx-auto grid max-w-2xl gap-5">
      <Button variant="outline" asChild className="justify-self-start"><Link href="/rooms">{t('back')}</Link></Button>
      <h1 className="text-title font-bold">{t('create')}</h1>
      {!profile || profile === 'missing' ? <p role="alert">{t('loadError')}</p> : profile.tag !== 'mentor' ? (
        <p role="alert">{t('mentorOnly')}</p>
      ) : (
        <div className={panel}>
          <RoomForm action={createRoom.bind(null, locale)} label={t('create')}>
            <label className="grid gap-1">{t('name')}<input name="name" required className={inputClass} /></label>
            <label className="grid gap-1">{t('description')}<textarea name="description" rows={3} className={inputClass} /></label>
            <label className="grid gap-1">{t('category')}<input name="category" required className={inputClass} /></label>
            <label className="grid gap-1">{t('tags')}<input name="tags" className={inputClass} /></label>
            <label className="grid gap-1">{t('level')}<select name="level" className={inputClass}>
              {(['beginner', 'intermediate', 'advanced'] as const).map((value) => <option key={value} value={value}>{t(value)}</option>)}
            </select></label>
            <label className="grid gap-1">{t('visibility')}<select name="visibility" className={inputClass}>
              <option value="public">{t('public')}</option><option value="private">{t('private')}</option>
            </select></label>
            <label className="grid gap-1">{t('capacity')}<input name="capacity" type="number" min={1} max={200} defaultValue={50} required className={inputClass} /></label>
          </RoomForm>
        </div>
      )}
    </section>
  );
}
