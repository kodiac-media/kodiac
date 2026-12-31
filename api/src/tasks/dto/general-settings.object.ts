import { Field, ObjectType } from "@nestjs/graphql";

@ObjectType()
export class GeneralSettings {
    @Field({ description: "Time zone of the schedules of tasks, for example Europe/Vienna" })
    timeZone: string;
}
