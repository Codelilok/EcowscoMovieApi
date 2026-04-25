import { useGetHomepage, getGetHomepageQueryKey, useGetTrending, getGetTrendingQueryKey } from "@workspace/api-client-react";
import { MovieCard, BannerCard } from "@/components/ui/movie-card";
import { Skeleton } from "@/components/ui/skeleton";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, LayoutGrid } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCallback } from "react";
import { motion } from "framer-motion";

function RailSkeleton() {
  return (
    <div className="space-y-4 mb-10">
      <Skeleton className="h-8 w-48" />
      <div className="flex gap-4 overflow-hidden">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="min-w-[160px] md:min-w-[200px]">
            <Skeleton className="aspect-[2/3] w-full rounded-lg" />
            <Skeleton className="h-4 w-3/4 mt-3" />
            <Skeleton className="h-3 w-1/2 mt-2" />
          </div>
        ))}
      </div>
    </div>
  );
}

function Rail({ title, items }: { title: string, items: any[] }) {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "start",
    containScroll: "trimSnaps",
    dragFree: true
  });

  const scrollPrev = useCallback(() => {
    if (emblaApi) emblaApi.scrollPrev();
  }, [emblaApi]);

  const scrollNext = useCallback(() => {
    if (emblaApi) emblaApi.scrollNext();
  }, [emblaApi]);

  if (!items || items.length === 0) return null;

  // Filter out items without subjects since rails can sometimes contain banner items
  const validItems = items.filter(item => item.subject || item.subjectId);

  if (validItems.length === 0) return null;

  return (
    <div className="mb-12 relative group">
      <div className="flex items-center justify-between mb-4 px-4 md:px-8">
        <h3 className="text-xl md:text-2xl font-bold tracking-tight text-foreground/90">{title}</h3>
        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity hidden md:flex">
          <Button variant="outline" size="icon" className="h-8 w-8 rounded-full bg-background/50 backdrop-blur border-border" onClick={scrollPrev}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8 rounded-full bg-background/50 backdrop-blur border-border" onClick={scrollNext}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
      
      <div className="overflow-hidden px-4 md:px-8" ref={emblaRef}>
        <div className="flex gap-4 py-2">
          {validItems.map((item, index) => (
            <motion.div 
              key={index}
              className="flex-none w-[140px] md:w-[180px] lg:w-[220px]"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: index * 0.05 }}
            >
              <MovieCard item={item.subject || item} />
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const { data: homepageData, isLoading, error } = useGetHomepage({
    query: {
      queryKey: getGetHomepageQueryKey()
    }
  });

  const { data: trendingData, isLoading: isLoadingTrending } = useGetTrending({
    query: {
      queryKey: getGetTrendingQueryKey()
    }
  });

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center min-h-[60vh]">
        <div className="w-20 h-20 bg-destructive/10 rounded-full flex items-center justify-center mb-6">
          <LayoutGrid className="w-10 h-10 text-destructive" />
        </div>
        <h2 className="text-2xl font-bold text-foreground mb-2">Couldn't load the catalog</h2>
        <p className="text-muted-foreground max-w-md">
          There was a problem reaching the servers. Please try refreshing the page.
        </p>
      </div>
    );
  }

  const rails = homepageData?.operatingList || [];
  const heroBanners = rails.find(r => r.type === "banner")?.banner?.items || [];
  const contentRails = rails.filter(r => r.type === "rail" && r.title);

  return (
    <div className="w-full pb-20">
      {/* Hero Section */}
      <section className="w-full mb-12">
        {isLoading ? (
          <div className="w-full aspect-[16/9] md:aspect-[16/7] lg:aspect-[21/7] px-4 md:px-8 pt-6">
            <Skeleton className="w-full h-full rounded-xl" />
          </div>
        ) : heroBanners.length > 0 ? (
          <div className="px-4 md:px-8 pt-6">
             <BannerCard item={heroBanners[0]} />
          </div>
        ) : null}
      </section>

      {/* Rails */}
      <section className="w-full">
        {isLoading ? (
          <div className="px-4 md:px-8">
            <RailSkeleton />
            <RailSkeleton />
            <RailSkeleton />
          </div>
        ) : (
          <>
            {trendingData?.movies && trendingData.movies.length > 0 && (
              <Rail title="Trending Movies" items={trendingData.movies.map(m => ({ subject: m }))} />
            )}
            {trendingData?.series && trendingData.series.length > 0 && (
              <Rail title="Trending Series" items={trendingData.series.map(s => ({ subject: s }))} />
            )}
            {contentRails.map((rail, idx) => (
              <Rail 
                key={idx} 
                title={rail.title || "Featured"} 
                items={rail.banner?.items || []} 
              />
            ))}
          </>
        )}
      </section>
    </div>
  );
}
