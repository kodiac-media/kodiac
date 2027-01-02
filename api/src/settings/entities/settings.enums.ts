import { registerEnumType } from "@nestjs/graphql";

export enum TranscodingQuality {
    dataSaver = "dataSaver",
    balanced = "balanced",
    high = "high",
}
registerEnumType(TranscodingQuality, { name: "TranscodingQuality" });
