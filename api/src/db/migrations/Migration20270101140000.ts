import { Migration } from '@mikro-orm/migrations';

export class Migration20270101140000 extends Migration {

  async up(): Promise<void> {
    this.addSql(`alter table "Title" add column "genres" text[] not null default '{}', add column "lockedFields" text[] not null default '{}';`);
    this.addSql(`alter table "Title" alter column "genres" drop default, alter column "lockedFields" drop default;`);

    // The English names of TMDB
    this.addSql(`update "Title" set "genres" = array(
      select distinct "key" from "TitleTranslation", unnest("TitleTranslation"."genres") as "name"
      join (values
        ('Action', 'action'),
        ('Action & Adventure', 'action'),
        ('Action & Adventure', 'adventure'),
        ('Adventure', 'adventure'),
        ('Animation', 'animation'),
        ('Comedy', 'comedy'),
        ('Crime', 'crime'),
        ('Documentary', 'documentary'),
        ('Drama', 'drama'),
        ('Family', 'family'),
        ('Fantasy', 'fantasy'),
        ('History', 'history'),
        ('Horror', 'horror'),
        ('Kids', 'kids'),
        ('Music', 'music'),
        ('Mystery', 'mystery'),
        ('News', 'news'),
        ('Reality', 'reality'),
        ('Romance', 'romance'),
        ('Sci-Fi & Fantasy', 'scienceFiction'),
        ('Sci-Fi & Fantasy', 'fantasy'),
        ('Science Fiction', 'scienceFiction'),
        ('Soap', 'soap'),
        ('Talk', 'talk'),
        ('Thriller', 'thriller'),
        ('War', 'war'),
        ('War & Politics', 'war'),
        ('Western', 'western')
      ) as "Genre" ("genre", "key") on "Genre"."genre" = "name"
      where "TitleTranslation"."title" = "Title"."id" and "TitleTranslation"."language" = 'en'
      order by "key"
    );`);
    this.addSql(`alter table "TitleTranslation" drop column "genres";`);

    // Contained a copy of the name so far
    this.addSql(`alter table "Title" alter column "sortName" drop not null;`);
    this.addSql(`update "Title" set "sortName" = null;`);
  }

}
