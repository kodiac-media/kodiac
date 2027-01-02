import { Migration } from "@mikro-orm/migrations";

export class Migration20261231160000 extends Migration {
    async up(): Promise<void> {
        this.addSql(`create extension if not exists "unaccent";`);
        // "Pokémon" and "pokemon" get the same key, and so do "Spider-Man" and "Spiderman"
        this.addSql(`create function "searchKey"(value text) returns text language sql stable strict parallel safe as $$
      select regexp_replace(lower(unaccent(normalize(value, NFC))), '[[:punct:][:space:]‘’“”„–—…·]', '', 'g')
    $$;`);
    }
}
