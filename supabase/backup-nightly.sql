-- ----------------------------------------------------------------
-- Naechtliche Sicherung der Vereinsdaten
--
-- Warum: app_data haelt nur den AKTUELLEN Stand. Geht etwas verloren -
-- durch einen Fehler in der App, einen Fehlgriff beim Loeschen oder einen
-- Zusammenfuehrungs-Konflikt -, laesst es sich ohne Sicherung nicht mehr
-- rekonstruieren. Genau das ist im November mehrfach passiert: Zusagen und
-- sogar ganze Termine waren weg, und die juengste Sicherung war Wochen alt.
--
-- Was passiert: Jede Nacht wird von jeder echten Datenzeile
-- (vereinsapp_v14__global und vereinsapp_v14__club_*) eine Kopie abgelegt:
--   vereinsapp_v14__backup_auto_<JJJJ-MM-TT>__<urspruenglicher Schluessel>
-- Sicherungen aelter als 14 Tage werden wieder entfernt, damit die Datenbank
-- nicht unbegrenzt waechst (14 x rund 220 KB, also wenige Megabyte).
--
-- Was NICHT gesichert wird: Statistik- und Testzeilen sowie die
-- Sicherungen selbst. Umfang: acht Zeilen, rund 228 KB pro Nacht.
--
-- Wiederherstellen (Beispiel: ein Verein auf den Stand vom 28.11.):
--   update app_data a
--      set value = b.value, updated_at = now()
--     from app_data b
--    where a.key = 'vereinsapp_v14__club_c_gd54d26'
--      and b.key = 'vereinsapp_v14__backup_auto_2026-11-28__vereinsapp_v14__club_c_gd54d26';
--   -- Vorher unbedingt eine Sicherung des JETZIGEN Standes anlegen.
-- Einzelne Termine holt man gezielter heraus, statt alles zurueckzurollen -
-- sonst verliert man die Antworten, die seit der Sicherung eingegangen sind.
-- ----------------------------------------------------------------

create or replace function public.vereinsapp_backup()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer := 0;
  tag text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
begin
  -- Nur die echten Datenzeilen: das Verzeichnis und die Vereins-Zeilen.
  -- Testzeilen, Statistiken und aeltere Rettungskopien bleiben aussen vor.
  insert into app_data(key, value, updated_at)
  select 'vereinsapp_v14__backup_auto_' || tag || '__' || key, value, now()
    from app_data
   where key = 'vereinsapp_v14__global'
      or key like 'vereinsapp\_v14\_\_club\_%' escape '\'
  on conflict (key) do update
    set value = excluded.value, updated_at = now();
  get diagnostics n = row_count;

  -- Aufraeumen: alles aelter als 14 Tage fliegt raus.
  delete from app_data
   where key like 'vereinsapp_v14__backup_auto_%'
     and updated_at < now() - interval '14 days';

  return n;
end;
$$;

-- Taeglich um 02:17 UTC. Bewusst nicht zur vollen Stunde und nicht zur
-- gleichen Zeit wie notify-daily (05:03 UTC).
select cron.schedule('vereinsapp-backup-nightly', '17 2 * * *',
                     $$select public.vereinsapp_backup();$$);
