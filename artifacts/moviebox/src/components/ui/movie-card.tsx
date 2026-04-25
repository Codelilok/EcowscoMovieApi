import { Link } from "wouter";
import { Star, Play, Clock, Calendar } from "lucide-react";
import type { CatalogItem, HomepageBannerItemsItem } from "@workspace/api-client-react/src/generated/api.schemas";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Badge } from "@/components/ui/badge";

export function MovieCard({ item }: { item: CatalogItem }) {
  const { title, cover, imdbRatingValue, releaseDate, detailPath, duration } = item;
  
  return (
    <Link href={`/title${detailPath || ""}`} className="group block relative rounded-lg overflow-hidden bg-card border border-border/40 hover:border-primary/50 transition-colors">
      <AspectRatio ratio={2 / 3} className="bg-muted overflow-hidden">
        {cover?.url ? (
          <img
            src={cover.url}
            alt={title}
            className="object-cover w-full h-full transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground bg-secondary/20">
            No cover
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-4">
          <div className="flex items-center justify-center w-12 h-12 rounded-full bg-primary text-primary-foreground mb-4 mx-auto transform translate-y-4 group-hover:translate-y-0 transition-transform duration-300 shadow-lg">
            <Play className="h-6 w-6 ml-1" />
          </div>
        </div>
      </AspectRatio>
      <div className="p-3">
        <h3 className="font-semibold text-sm line-clamp-1 group-hover:text-primary transition-colors" title={title}>
          {title}
        </h3>
        <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
          {releaseDate ? (
            <span className="flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              {releaseDate.split("-")[0]}
            </span>
          ) : (
            <span />
          )}
          {imdbRatingValue && (
            <span className="flex items-center gap-1 text-amber-500 font-medium">
              <Star className="w-3 h-3 fill-current" />
              {imdbRatingValue}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function BannerCard({ item }: { item: HomepageBannerItemsItem }) {
  if (!item.subject) return null;
  const { title, cover, detailPath } = item.subject;
  
  return (
    <Link href={`/title${detailPath || ""}`} className="group block relative w-full rounded-xl overflow-hidden shadow-2xl bg-card border border-border/40">
      <AspectRatio ratio={16 / 7} className="bg-muted overflow-hidden">
        {cover?.url ? (
          <img
            src={cover.url}
            alt={title || "Banner"}
            className="object-cover w-full h-full transition-transform duration-700 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted-foreground bg-secondary/20">
            No banner image
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent flex flex-col justify-end p-6 md:p-10">
          <Badge variant="secondary" className="w-fit mb-3 bg-primary/20 text-primary hover:bg-primary/30 border-primary/30">
            Featured
          </Badge>
          <h2 className="text-2xl md:text-4xl lg:text-5xl font-bold mb-4 drop-shadow-md text-foreground max-w-3xl line-clamp-2">
            {title}
          </h2>
          <div className="flex items-center gap-4">
            <div className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground shadow hover:bg-primary/90 h-10 px-6 py-2">
              <Play className="w-4 h-4 fill-current" />
              Watch Now
            </div>
            {item.subject.imdbRatingValue && (
              <div className="flex items-center gap-1.5 text-amber-500 bg-background/50 backdrop-blur-sm px-3 py-1.5 rounded-md text-sm font-medium shadow-sm border border-border/50">
                <Star className="w-4 h-4 fill-current" />
                {item.subject.imdbRatingValue} IMDb
              </div>
            )}
          </div>
        </div>
      </AspectRatio>
    </Link>
  );
}
