-- D142: Sole Rolls gets its picture, the same for all three levels.
--
-- Data only. A migration of its own because 20261120000400 had already been run on the hosted
-- project before this drill was added to it. The file is put in the `practice-library` bucket by
-- hand (sole-rolls/drill.webp).

update public.library_items i
   set content = jsonb_set(
         i.content,
         '{home,levels}',
         (select jsonb_agg(
                   l.lvl || jsonb_build_object(
                     'image',
                     jsonb_build_object('path', 'sole-rolls/drill.webp', 'width', 1000, 'height', 1250))
                   order by l.n)
            from jsonb_array_elements(i.content #> '{home,levels}') with ordinality as l(lvl, n))
       )
 where i.slug = 'sole-rolls'
   and i.category = 'home'
   and jsonb_array_length(i.content #> '{home,levels}') > 0;
