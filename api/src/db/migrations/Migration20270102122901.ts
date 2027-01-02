import { Migration } from "@mikro-orm/migrations";

export class Migration20270102122901 extends Migration {
    async up(): Promise<void> {
        // "Pokémon" and "pokemon" get the same text, and so do "Spider-Man" and "Spiderman". Words stay separated by one space.
        // Generated columns need an immutable function. `unaccent` is only stable because its dictionary can be replaced.
        this.addSql(`create function "searchText"(value text) returns text language sql immutable strict parallel safe as $$
      select trim(regexp_replace(
        regexp_replace(lower(public.unaccent('public.unaccent'::regdictionary, normalize(value, NFC))), '[[:punct:]‘’“”„–—…·]', '', 'g'),
        '[[:space:]]+', ' ', 'g'
      ))
    $$;`);
        this.addSql(`alter table "TitleTranslation" add column "nameSearchText" text generated always as ("searchText"("name")) stored null;`);
        this.addSql(
            `alter table "Title" add column "detectedNameSearchText" text generated always as ("searchText"("detectedName")) stored null, add column "originalNameSearchText" text generated always as ("searchText"("originalName")) stored null;`,
        );
        this.addSql(`drop function "searchKey"(text);`);
    }
}
