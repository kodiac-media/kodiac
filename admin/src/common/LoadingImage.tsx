import { Video } from "@dextinity/admin-icons";
import { keyframes, styled } from "@mui/material/styles";
import { type ImgHTMLAttributes, useLayoutEffect, useRef, useState } from "react";

interface LoadingImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "className" | "style" | "onLoad" | "onError"> {
    /** For images on a dark background */
    isDark?: boolean;
    isPale?: boolean;
    /** Shows the whole image with a margin instead of cropping it */
    isContained?: boolean;
    /** Part of the image that stays visible when it is cropped */
    objectPosition?: string;
}

/** Fills its parent, which needs a `position` and a size. Shows an `ImagePlaceholder` until the image is loaded, and if it cannot be loaded. */
export function LoadingImage({ isDark, isPale = false, isContained = false, objectPosition, src, alt = "", ...props }: LoadingImageProps) {
    const ref = useRef<HTMLImageElement>(null);
    // Stays set when `src` changes, because browsers show the previous image until the new one is loaded
    const [isLoaded, setIsLoaded] = useState(false);
    const [failedSrc, setFailedSrc] = useState<string>();

    // Shows images from the cache of the browser without fading in
    useLayoutEffect(() => {
        if (ref.current?.complete && ref.current.naturalWidth > 0) {
            setIsLoaded(true);
        }
    }, []);

    const hasFailed = failedSrc !== undefined && failedSrc === src;
    const isVisible = isLoaded && !hasFailed;

    return (
        <>
            {/* Stays as the background while the image fades in */}
            <ImagePlaceholder isDark={isDark} isLoading={!isVisible && !hasFailed} hasIcon={!isVisible} />
            <Image
                {...props}
                ref={ref}
                src={src}
                alt={alt}
                onLoad={() => setIsLoaded(true)}
                onError={() => setFailedSrc(src)}
                style={{ opacity: isVisible ? (isPale ? 0.35 : 1) : 0, objectPosition, ...(isContained && { objectFit: "contain", padding: "10%" }) }}
            />
        </>
    );
}

interface ImagePlaceholderProps {
    isLoading?: boolean;
    isDark?: boolean;
    hasIcon?: boolean;
}

/** Fills its parent like `LoadingImage`. */
export function ImagePlaceholder({ isLoading = false, isDark = false, hasIcon = true }: ImagePlaceholderProps) {
    return (
        <Placeholder isLoading={isLoading} isDark={isDark} aria-hidden>
            {hasIcon && <Video color="inherit" sx={{ fontSize: "clamp(16px, 20cqmin, 48px)" }} />}
        </Placeholder>
    );
}

const shimmer = keyframes`
    from { transform: translateX(-100%); }
    60%, to { transform: translateX(100%); }
`;

const Placeholder = styled("span", { shouldForwardProp: (prop) => prop !== "isLoading" && prop !== "isDark" })<{
    isLoading: boolean;
    isDark: boolean;
}>(({ theme, isLoading, isDark }) => ({
    position: "absolute",
    inset: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    containerType: "size",
    borderRadius: "inherit",
    backgroundColor: isDark ? theme.palette.grey[900] : theme.palette.grey[100],
    color: isDark ? theme.palette.grey[400] : theme.palette.action.disabled,
    ...(isLoading && {
        "&::after": {
            content: '""',
            position: "absolute",
            inset: 0,
            background: `linear-gradient(100deg, transparent 20%, rgb(255 255 255 / ${isDark ? 10 : 55}%) 50%, transparent 80%)`,
            animation: `${shimmer} 1.8s ease-in-out infinite`,
        },
        "@media (prefers-reduced-motion: reduce)": { "&::after": { display: "none" } },
    }),
}));

const Image = styled("img")({
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    borderRadius: "inherit",
    objectFit: "cover",
    transition: "opacity 250ms",
});
