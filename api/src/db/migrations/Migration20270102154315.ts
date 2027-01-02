import { Migration } from "@mikro-orm/migrations";

export class Migration20270102154315 extends Migration {
    override async up(): Promise<void> {
        this.addSql(
            `alter table "Settings" add column "isVideoTranscodingAllowed" boolean not null default true, add column "isAudioTranscodingAllowed" boolean not null default true, add column "transcodingDevice" text null, add column "transcodingQuality" text not null default 'balanced', add column "maxTranscodingHeight" integer not null default 1080, add column "maxVideoTranscodings" integer null default 3;`,
        );
        this.addSql(
            `alter table "Settings" add constraint "Settings_transcodingQuality_check" check ("transcodingQuality" in ('dataSaver', 'balanced', 'high'));`,
        );
    }
}
