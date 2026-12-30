import { BlobStorageConfig, IsUndefinable } from "@dextinity/cms-api";
import { PrivateSiteConfig } from "@src/site-configs";
import { Transform, Type } from "class-transformer";
import { IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUrl, Min, MinLength, ValidateIf } from "class-validator";

export class EnvironmentVariables {
    @IsIn(["development", "production", "test"])
    NODE_ENV: "development" | "production" | "test";

    @IsString()
    POSTGRESQL_HOST: string;

    @IsOptional()
    @IsBoolean()
    @Transform(({ value }) => value === "true")
    POSTGRESQL_USE_SSL: boolean;

    @IsOptional()
    @IsString()
    POSTGRESQL_CA_CERT?: string;

    @Type(() => Number)
    @IsInt()
    POSTGRESQL_PORT: number;

    @IsString()
    POSTGRESQL_DB: string;

    @IsString()
    POSTGRESQL_USER: string;

    @IsString()
    POSTGRESQL_PASSWORD: string;

    @IsString()
    API_URL: string;

    @IsString()
    @MinLength(16)
    BASIC_AUTH_SYSTEM_USER_PASSWORD: string;

    @IsString()
    IDP_CLIENT_ID: string;

    @IsString()
    IDP_JWKS_URI: string;

    @IsString()
    @IsOptional()
    IDP_END_SESSION_ENDPOINT?: string;

    @IsString()
    @IsOptional()
    POST_LOGOUT_REDIRECT_URI?: string;

    @IsString()
    @IsUndefinable()
    SERVER_HOST?: string;

    @Type(() => Number)
    @IsInt()
    API_PORT: number;

    @IsString()
    CORS_ALLOWED_ORIGIN: string;

    @IsString()
    IMGPROXY_SALT: string;

    @IsString()
    IMGPROXY_URL: string;

    @IsString()
    IMGPROXY_KEY: string;

    @IsString()
    @MinLength(16)
    DAM_SECRET: string;

    @IsString()
    BLOB_STORAGE_DRIVER: BlobStorageConfig["backend"]["driver"];

    @ValidateIf((variables: EnvironmentVariables) => variables.BLOB_STORAGE_DRIVER === "file")
    @IsString()
    FILE_STORAGE_PATH: string;

    @ValidateIf((variables: EnvironmentVariables) => variables.BLOB_STORAGE_DRIVER === "azure")
    @IsString()
    AZURE_ACCOUNT_NAME: string;

    @ValidateIf((variables: EnvironmentVariables) => variables.BLOB_STORAGE_DRIVER === "azure")
    @IsString()
    AZURE_ACCOUNT_KEY: string;

    @IsString()
    BLOB_STORAGE_DIRECTORY_PREFIX: string;

    @ValidateIf((variables: EnvironmentVariables) => variables.BLOB_STORAGE_DRIVER === "s3")
    @IsString()
    S3_REGION: string;

    @ValidateIf((variables: EnvironmentVariables) => variables.BLOB_STORAGE_DRIVER === "s3")
    @IsString()
    S3_ENDPOINT: string;

    @ValidateIf((variables: EnvironmentVariables) => variables.BLOB_STORAGE_DRIVER === "s3")
    @IsString()
    S3_BUCKET: string;

    @ValidateIf((variables: EnvironmentVariables) => variables.BLOB_STORAGE_DRIVER === "s3")
    @IsString()
    S3_ACCESS_KEY_ID: string;

    @ValidateIf((variables: EnvironmentVariables) => variables.BLOB_STORAGE_DRIVER === "s3")
    @IsString()
    S3_SECRET_ACCESS_KEY: string;

    @IsString()
    @IsOptional()
    CDN_ORIGIN_CHECK_SECRET?: string;

    @IsArray()
    @Transform(({ value }) => JSON.parse(Buffer.from(value, "base64").toString()))
    PRIVATE_SITE_CONFIGS: PrivateSiteConfig[];

    @IsArray()
    @IsEmail({}, { each: true })
    @Transform(({ value }: { value: string }) => value.split(",").filter((v) => v))
    ACL_ALL_PERMISSIONS_EMAILS: string[] = [];

    @IsString()
    MEDIA_SERVICE_URL: string;

    @IsString()
    @MinLength(16)
    MEDIA_SERVICE_TOKEN: string;

    @Type(() => Number)
    @IsInt()
    @Min(0)
    LIBRARY_SCAN_INTERVAL_MINUTES: number = 60;

    @IsString()
    @IsOptional()
    TMDB_ACCESS_TOKEN?: string;

    @IsUrl({ require_tld: false })
    TMDB_API_URL: string = "https://api.themoviedb.org/3";

    @IsUrl({ require_tld: false })
    TMDB_IMAGE_URL: string = "https://image.tmdb.org/t/p";

    @IsString()
    @MinLength(16)
    SITE_PREVIEW_SECRET: string;
}
