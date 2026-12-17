#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <time.h>
#include <math.h>

static void conv(const float *x,float *y,const float *w,int width,int height){
 for(int j=0;j<height;j++) for(int i=0;i<width;i++)
 for(int o=0;o<16;o++){
  float s=0;
  for(int dy=-1;dy<=1;dy++) for(int dx=-1;dx<=1;dx++){
   int a=i+dx,b=j+dy;
   if(a<0)a=0; if(a>=width)a=width-1;
   if(b<0)b=0; if(b>=height)b=height-1;
   size_t base=((size_t)b*width+a)*16;
   size_t k=(o*9+(dy+1)*3+dx+1)*16;
   for(int c=0;c<16;c++)s+=x[base+c]*w[k+c];
  }
  y[((size_t)j*width+i)*16+o]=s>0?s:0;
 }
}
int main(int argc,char **argv){
 int width=argc>1?atoi(argv[1]):64,height=argc>2?atoi(argv[2]):36;
 if(width<1||height<1||width>1920||height>1080)return 2;
 size_t n=(size_t)width*height*16;
 float *a=malloc(n*sizeof(float)),*b=malloc(n*sizeof(float));
 float w[2304];
 if(!a||!b){free(a);free(b);return 3;}
 for(size_t i=0;i<n;i++)a[i]=(float)(i%17)/16;
 for(size_t i=0;i<2304;i++)w[i]=1.0f/144;
 clock_t start=clock();
 for(int l=0;l<6;l++){conv(a,b,w,width,height);float *t=a;a=b;b=t;}
 clock_t end=clock(); double sum=0;
 for(size_t i=0;i<n;i++){if(!isfinite(a[i])){free(a);free(b);return 4;}sum+=a[i];}
 printf("CPU reference %dx%d six layers: %.3f ms, checksum %.9f\n",width,height,1000.0*(end-start)/CLOCKS_PER_SEC,sum);
 free(a);free(b);return 0;
}
