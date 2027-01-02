import {
    BlockData,
    BlockField,
    BlockInput,
    blockInputToData,
    createBlock,
    SitemapPageChangeFrequency,
    SitemapPagePriority,
} from "@dextinity/cms-api";
import { Type } from "class-transformer";
import { IsBoolean, IsEnum, IsJSON, IsOptional, IsString, IsUrl, ValidateNested } from "class-validator";

class AlternativeLinkData extends BlockData {
    @BlockField({ nullable: true })
    code?: string;

    @BlockField({ nullable: true })
    url?: string;
}

class AlternativeLinkInput extends BlockInput {
    @BlockField({ nullable: true })
    @IsOptional()
    @IsString()
    code?: string;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsUrl()
    url?: string;

    transformToBlockData(): AlternativeLinkData {
        return blockInputToData(AlternativeLinkData, this);
    }
}

class SeoBlockData extends BlockData {
    @BlockField({ nullable: true })
    htmlTitle?: string;

    @BlockField({ nullable: true })
    metaDescription?: string;

    @BlockField({ nullable: true })
    openGraphTitle?: string;

    @BlockField({ nullable: true })
    openGraphDescription?: string;

    @BlockField({ nullable: true })
    structuredData?: string;

    @BlockField()
    noIndex: boolean;

    @BlockField({ type: "enum", enum: SitemapPagePriority })
    priority: SitemapPagePriority;

    @BlockField({ type: "enum", enum: SitemapPageChangeFrequency })
    changeFrequency: SitemapPageChangeFrequency;

    @BlockField({ nullable: true })
    canonicalUrl?: string;

    @Type(() => AlternativeLinkData)
    @BlockField(AlternativeLinkData)
    alternativeLinks: AlternativeLinkData[] = [];
}

class SeoBlockInput extends BlockInput {
    @BlockField({ nullable: true })
    @IsOptional()
    @IsString()
    htmlTitle?: string;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsString()
    metaDescription?: string;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsString()
    openGraphTitle?: string;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsString()
    openGraphDescription?: string;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsJSON()
    structuredData?: string;

    @BlockField()
    @IsBoolean()
    noIndex: boolean;

    @BlockField({ type: "enum", enum: SitemapPagePriority })
    @IsEnum(SitemapPagePriority)
    priority: SitemapPagePriority;

    @BlockField({ type: "enum", enum: SitemapPageChangeFrequency })
    @IsEnum(SitemapPageChangeFrequency)
    changeFrequency: SitemapPageChangeFrequency;

    @BlockField({ nullable: true })
    @IsOptional()
    @IsUrl()
    canonicalUrl?: string;

    @Type(() => AlternativeLinkInput)
    @BlockField(AlternativeLinkInput)
    @ValidateNested({ each: true })
    alternativeLinks: AlternativeLinkInput[] = [];

    transformToBlockData(): SeoBlockData {
        return blockInputToData(SeoBlockData, this);
    }
}

/** The SEO block of Dextinity always has an image from the DAM, which Kodiac doesn't have. */
export const SeoBlock = createBlock(SeoBlockData, SeoBlockInput, "Seo");
