import { useSearchCatalog, getSearchCatalogQueryKey } from "@workspace/api-client-react";
import { MovieCard } from "@/components/ui/movie-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Search, Frown } from "lucide-react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";

export default function SearchPage() {
  const [location] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const keyword = searchParams.get("keyword") || "";
  const subjectTypeStr = searchParams.get("subjectType");
  const subjectType = subjectTypeStr ? parseInt(subjectTypeStr, 10) : 0;
  const page = parseInt(searchParams.get("page") || "1", 10);

  const { data: searchData, isLoading, error } = useSearchCatalog(
    { keyword: keyword || "a", page, perPage: 24, subjectType: subjectType || undefined },
    {
      query: {
        enabled: true,
        queryKey: getSearchCatalogQueryKey({ keyword: keyword || "a", page, perPage: 24, subjectType: subjectType || undefined }),
      }
    }
  );

  const setPage = (newPage: number) => {
    const url = new URL(window.location.href);
    url.searchParams.set("page", newPage.toString());
    window.history.pushState({}, "", url.pathname + url.search);
    window.dispatchEvent(new Event("popstate"));
  };

  const setSubjectType = (type: number) => {
    const url = new URL(window.location.href);
    if (type === 0) url.searchParams.delete("subjectType");
    else url.searchParams.set("subjectType", type.toString());
    url.searchParams.set("page", "1");
    window.history.pushState({}, "", url.pathname + url.search);
    window.dispatchEvent(new Event("popstate"));
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            {keyword ? `Search: "${keyword}"` : "Browse Catalog"}
          </h1>
          {searchData?.pager && (
            <p className="text-muted-foreground mt-1">
              Found {searchData.pager.totalCount} results
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button 
            variant={subjectType === 0 ? "default" : "outline"} 
            size="sm"
            onClick={() => setSubjectType(0)}
            className="rounded-full"
          >
            All
          </Button>
          <Button 
            variant={subjectType === 1 ? "default" : "outline"} 
            size="sm"
            onClick={() => setSubjectType(1)}
            className="rounded-full"
          >
            Movies
          </Button>
          <Button 
            variant={subjectType === 2 ? "default" : "outline"} 
            size="sm"
            onClick={() => setSubjectType(2)}
            className="rounded-full"
          >
            TV Series
          </Button>
          <Button 
            variant={subjectType === 4 ? "default" : "outline"} 
            size="sm"
            onClick={() => setSubjectType(4)}
            className="rounded-full"
          >
            Anime
          </Button>
        </div>
      </div>

      {error ? (
        <div className="py-20 text-center flex flex-col items-center">
          <Frown className="w-16 h-16 text-muted-foreground mb-4 opacity-20" />
          <h2 className="text-xl font-semibold mb-2">Search unavailable</h2>
          <p className="text-muted-foreground">We couldn't reach the search service right now.</p>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 md:gap-6">
          {[...Array(12)].map((_, i) => (
            <div key={i}>
              <Skeleton className="aspect-[2/3] w-full rounded-lg" />
              <Skeleton className="h-4 w-3/4 mt-3" />
              <Skeleton className="h-3 w-1/2 mt-2" />
            </div>
          ))}
        </div>
      ) : !searchData?.items || searchData.items.length === 0 ? (
        <div className="py-20 text-center flex flex-col items-center">
          <Search className="w-16 h-16 text-muted-foreground mb-4 opacity-20" />
          <h2 className="text-xl font-semibold mb-2">No results found</h2>
          <p className="text-muted-foreground">Try adjusting your search terms or filters.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 md:gap-6">
            {searchData.items.map((item, i) => (
              <div key={i} className="animate-in fade-in zoom-in duration-500" style={{ animationDelay: `${i * 50}ms`, animationFillMode: 'both' }}>
                <MovieCard item={item} />
              </div>
            ))}
          </div>

          {searchData.pager && searchData.pager.totalCount > 0 && (
            <div className="flex justify-center items-center gap-4 mt-12">
              <Button 
                variant="outline" 
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span className="text-sm font-medium text-muted-foreground">
                Page {page}
              </span>
              <Button 
                variant="outline" 
                disabled={!searchData.pager.hasMore}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
